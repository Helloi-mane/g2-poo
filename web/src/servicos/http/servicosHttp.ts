// liga as telas do app na nossa API (main.ts)
// as telas só conhecem os contratos (servicos/contratos.ts), então aqui eu traduzo:
// o que a tela pede -> rota da API -> resposta da API -> formato que a tela espera
//
// pra usar: na pasta web, rodar "npm run dev:api" (e a API com "deno task dev" na pasta projeto)
import {
  CategoriaAlimento,
  CategoriaItem,
  CondicaoItem,
  StatusProduto,
  StatusReserva,
  TipoProduto,
} from "../../dominio/enums";
import { ErroDominio } from "../../dominio/erros";
import type {
  ConversaDetalhada,
  DadosProduto,
  FiltrosBusca,
  Mensagem,
  PontoDeVenda,
  Produto,
  ProdutoComVendedor,
  ReservaDetalhada,
  ResumoConversa,
  RelatorioClientes,
  ResumoVendedor,
  Usuario,
  UsuarioPublico,
} from "../../dominio/tipos";
import type { Servicos } from "../contratos";

// ---------- o que a API devolve (igual aos *_json do main.ts) ----------

interface api_vendedor {
  id: string;
  nome: string;
  fotoUrl: string | null;
  numeroDeVendas?: number;
  curso?: string;
  campus?: string;
}

interface api_usuario extends api_vendedor {
  email: string;
  telefone: string;
  numeroDeCompras: number;
  numeroDeVendas: number;
}

interface api_produto {
  id: string;
  nome: string;
  preco: number;
  quantidade: number;
  horaInicio: string;
  horaFim: string;
  tipo: string | null; //null = produto geral
  categoria: string;
  descricao: string;
  fotoUrl: string | null;
  criadoEm: string | null;
  condicao: string | null;
  feitoNoDia: boolean;
  pausado: boolean; //da Helo
  pontoVenda: string; //da Helo: onde retirar
  disponivelAgora: boolean;
  vendedor: api_vendedor;
}

interface api_reserva {
  id: string;
  produto: api_produto;
  quantidade: number;
  precoUnitario: number;
  status: string;
  confirmadaPeloVendedor: boolean;
  confirmadaPeloCliente: boolean;
  criadaEm: string | null;
  expiraEm: string | null;
  finalizadaEm: string | null;
  horarioRetirada: string | null;
  observacao: string | null;
  cliente: { id: string; nome: string };
  vendedor: { id: string; nome: string };
}

interface api_relatorio {
  clientes: Array<Omit<RelatorioClientes["clientes"][number], "fiel" | "inativo" | "fotoUrl" | "ultimaCompra"> & { fotoUrl: string | null; ultimaCompra: string | null }>;
  clientesFieis: string[];
  clientesInativos: string[];
  horariosCompra: RelatorioClientes["horariosCompra"];
  taxaCancelamento: number;
  produtosVendidosJuntos: RelatorioClientes["produtosVendidosJuntos"];
}

interface api_mensagem {
  id: string;
  autorId: string;
  texto: string;
  enviadaEm: string | null;
  lida: boolean;
}

interface api_conversa {
  id: string;
  outro: api_vendedor | null;
  produto: api_produto | null;
  ultimaMensagem: api_mensagem | null;
  naoLidas: number;
  mensagens?: api_mensagem[];
}

// ---------- chamada da API ----------

export function criarServicosHttp(base_url: string): Servicos {

  //faz a requisição e devolve o JSON. se a API respondeu { erro }, vira um ErroDominio com a mensagem dela
  async function chamar<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {

    let resposta: Response;

    try {
      resposta = await fetch(base_url + caminho, {
        method: metodo,
        credentials: "include", //manda o cookie da sessão
        headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new ErroDominio("Sem conexão com o servidor. A API (deno task dev) está rodando?", "SEM_CONEXAO");
    }

    if(resposta.status === 204) //deu certo e não tem corpo
      return undefined as T;

    const dados = await resposta.json().catch(() => undefined);

    if(!resposta.ok) {
      const erro = dados?.erro;
      throw new ErroDominio(erro?.mensagem ?? "Algo deu errado. Tente novamente.", erro?.codigo ?? "ERRO");
    }

    return dados as T;
  }

  //coisas que a API ainda não tem (editar pontos de venda, nome da loja...)
  function nao_disponivel(): never {
    throw new ErroDominio("Isso ainda não está disponível nesta versão do app.", "NAO_DISPONIVEL");
  }

  // ---------- conversões: API -> formato das telas ----------

  //na API o horário e o local de retirada são do produto. as telas usam "pontos de venda", então cada produto vira um ponto
  function ponto_do_produto(p: api_produto): PontoDeVenda {
    return {
      id: "ponto-" + p.id,
      local: p.pontoVenda || "A combinar",
      dias: [0, 1, 2, 3, 4, 5, 6], //todos os dias
      horaInicio: p.horaInicio,
      horaFim: p.horaFim,
    };
  }

  //vários produtos do mesmo vendedor -> pontos sem repetir o mesmo horário
  function pontos_dos_produtos(produtos: api_produto[]): PontoDeVenda[] {

    const pontos: PontoDeVenda[] = [];

    for(const p of produtos) {

      const ja_tem = pontos.some((x) => x.horaInicio === p.horaInicio && x.horaFim === p.horaFim && x.local === (p.pontoVenda || "A combinar"));

      if(!ja_tem)
        pontos.push({ ...ponto_do_produto(p), id: "ponto-" + p.horaInicio + "-" + p.horaFim + "-" + p.pontoVenda });
    }

    return pontos;
  }

  //todo mundo pode vender (não precisamos de nome de loja), então todo usuário tem perfil de vendedor
  function para_usuario_publico(v: api_vendedor, pontos: PontoDeVenda[] = []): UsuarioPublico {
    return {
      id: v.id,
      nome: v.nome,
      curso: v.curso ?? "",
      campus: v.campus ?? "",
      fotoUrl: v.fotoUrl ?? undefined,
      numeroDeVendas: v.numeroDeVendas ?? 0,
      perfilVendedor: {
        nomeLoja: v.nome,
        pontosDeVenda: pontos,
        avaliacao: 0,
        ativadoEm: new Date(0).toISOString(),
      },
    };
  }

  function para_usuario(u: api_usuario, pontos: PontoDeVenda[] = []): Usuario {
    return {
      ...para_usuario_publico(u, pontos),
      email: u.email,
      telefone: u.telefone || undefined,
      emailVerificado: true, //a API ainda não tem verificação por e-mail
      numeroDeCompras: u.numeroDeCompras,
    };
  }

  function para_produto(p: api_produto): Produto {

    const base = {
      id: p.id,
      titulo: p.nome,
      descricao: p.descricao,
      fotoUrl: p.fotoUrl ?? "",
      preco: p.preco,
      estoque: p.quantidade,
      status: p.pausado ? StatusProduto.PAUSADO : p.quantidade > 0 ? StatusProduto.ATIVO : StatusProduto.ESGOTADO,
      vendedorId: p.vendedor.id,
      criadoEm: p.criadoEm ?? new Date().toISOString(),
      horaInicio: p.horaInicio,
      horaFim: p.horaFim,
      pontoVenda: p.pontoVenda,
    };

    //comida: o tipo da API (DOCE, SALGADO...) é a categoria da tela
    if(p.tipo !== null) {

      const categorias = Object.values(CategoriaAlimento) as string[];
      const categoria = categorias.includes(p.tipo.toUpperCase()) ? p.tipo.toUpperCase() : CategoriaAlimento.LANCHE;

      return { ...base, tipo: TipoProduto.ALIMENTO, categoria: categoria as CategoriaAlimento, feitoNoDia: p.feitoNoDia };
    }

    const categorias = Object.values(CategoriaItem) as string[];
    const categoria = categorias.includes(p.categoria) ? p.categoria : CategoriaItem.MATERIAIS;

    return {
      ...base,
      tipo: TipoProduto.ITEM,
      categoria: categoria as CategoriaItem,
      condicao: p.condicao === "NOVO" ? CondicaoItem.NOVO : CondicaoItem.USADO,
    };
  }

  function para_produto_com_vendedor(p: api_produto): ProdutoComVendedor {
    return { ...para_produto(p), vendedor: para_usuario_publico(p.vendedor, [ponto_do_produto(p)]) };
  }

  function para_reserva(r: api_reserva): ReservaDetalhada {

    const ponto = ponto_do_produto(r.produto);
    const criada = r.criadaEm ?? new Date().toISOString();

    return {
      id: r.id,
      produtoId: r.produto.id,
      clienteId: r.cliente.id,
      vendedorId: r.vendedor.id,
      quantidade: r.quantidade,
      precoUnitario: r.precoUnitario,
      pontoDeRetiradaId: ponto.id,
      horario: r.horarioRetirada ?? criada,
      observacao: r.observacao ?? undefined,
      status: r.status as StatusReserva,
      confirmadaPeloVendedor: r.confirmadaPeloVendedor,
      confirmadaPeloCliente: r.confirmadaPeloCliente,
      criadaEm: criada,
      expiraEm: r.expiraEm ?? criada,
      atualizadaEm: r.finalizadaEm ?? criada,
      produto: para_produto(r.produto),
      cliente: para_usuario_publico({ ...r.cliente, fotoUrl: null }),
      vendedor: para_usuario_publico({ ...r.vendedor, fotoUrl: null }, [ponto]),
      pontoDeRetirada: ponto,
    };
  }

  function para_mensagem(m: api_mensagem): Mensagem {
    return { id: m.id, autorId: m.autorId, texto: m.texto, enviadaEm: m.enviadaEm ?? new Date().toISOString(), lida: m.lida };
  }

  function para_resumo_conversa(c: api_conversa): ResumoConversa {

    const ultima = c.ultimaMensagem ? para_mensagem(c.ultimaMensagem) : undefined;

    return {
      id: c.id,
      outro: para_usuario_publico(c.outro ?? { id: "", nome: "Usuário removido", fotoUrl: null }),
      ultimaMensagem: ultima,
      naoLidas: c.naoLidas,
      atualizadaEm: ultima?.enviadaEm ?? new Date(0).toISOString(),
      contexto: c.produto ? { tipo: "PRODUTO", produto: para_produto(c.produto) } : undefined,
    };
  }

  // ---------- conversões: tela -> corpo da API ----------

  function corpo_do_produto(d: DadosProduto) {
    return {
      nome: d.titulo,
      preco: d.preco,
      quantidade: d.estoque,
      horaInicio: d.horaInicio ?? "00:00",
      horaFim: d.horaFim ?? "23:59",
      tipo: d.tipo === TipoProduto.ALIMENTO ? d.categoria : undefined, //comida: a categoria vai no tipo
      categoria: d.tipo === TipoProduto.ITEM ? d.categoria : undefined,
      condicao: d.tipo === TipoProduto.ITEM ? d.condicao : undefined,
      feitoNoDia: d.tipo === TipoProduto.ALIMENTO ? d.feitoNoDia : undefined,
      descricao: d.descricao,
      pontoVenda: d.pontoVenda,
      foto: d.fotoUrl || null, //data URL de uma foto nova ou o endereço da que já tinha
    };
  }

  //busca o usuário logado + os pontos (horários) dos produtos dele. null se não estiver logado
  async function usuario_logado(): Promise<Usuario | null> {

    let u: api_usuario;

    try {
      u = await chamar<api_usuario>("GET", "/eu");
    } catch(e) {
      if(e instanceof ErroDominio && e.codigo === "NAO_AUTENTICADO")
        return null;
      throw e;
    }

    const meus = await chamar<api_produto[]>("GET", "/minha-loja/produtos");

    return para_usuario(u, pontos_dos_produtos(meus));
  }

  async function usuario_obrigatorio(): Promise<Usuario> {

    const u = await usuario_logado();

    if(!u)
      throw new ErroDominio("Faça login para continuar.", "NAO_AUTENTICADO");

    return u;
  }

  //monta a URL da busca: /produtos?texto=...&tipo=...
  function query_da_busca(f: FiltrosBusca): string {

    const p = new URLSearchParams();

    if(f.texto) p.set("texto", f.texto);
    if(f.tipo) p.set("tipo", f.tipo);
    if(f.categorias?.length) p.set("categorias", f.categorias.join(","));
    if(f.precoMin !== undefined) p.set("precoMin", String(f.precoMin));
    if(f.precoMax !== undefined) p.set("precoMax", String(f.precoMax));
    if(f.vendedorId) p.set("vendedorId", f.vendedorId);
    if(f.disponivelAgora) p.set("disponivelAgora", "true");
    if(f.ordenarPor) p.set("ordenarPor", f.ordenarPor);

    const texto = p.toString();
    return texto ? "?" + texto : "";
  }

  // ---------- os serviços que as telas usam ----------

  return {
    auth: {
      usuarioAtual: usuario_logado,

      async entrar(email, senha) {
        await chamar("POST", "/auth/entrar", { email, senha });
        return usuario_obrigatorio();
      },

      //a API não tem código por e-mail: cadastra e já faz o login (a rota de cadastro não cria sessão, só o /entrar)
      async cadastrar(d) {
        const u = await chamar<api_usuario>("POST", "/auth/cadastro", { nome: d.nome, email: d.email, senha: d.senha, curso: d.curso, campus: d.campus });
        await chamar("POST", "/auth/entrar", { email: d.email, senha: d.senha });
        return { email: u.email };
      },

      verificarEmail: () => usuario_obrigatorio(),
      reenviarCodigo: async () => {},

      async sair() {
        await chamar("POST", "/auth/sair");
      },

      async editarPerfil(d) {
        await chamar("PATCH", "/eu", { nome: d.nome, curso: d.curso, campus: d.campus, telefone: d.telefone ?? "", foto: d.fotoUrl ?? null });
        return usuario_obrigatorio();
      },

      //todo usuário já pode vender
      ativarPerfilVendedor: () => usuario_obrigatorio(),
    },

    produtos: {
      async obter(id) {
        return para_produto_com_vendedor(await chamar<api_produto>("GET", "/produtos/" + id));
      },

      async doVendedor(vendedor_id) {
        const lista = await chamar<api_produto[]>("GET", "/vendedores/" + vendedor_id + "/produtos");
        const produtos: Produto[] = [];
        for(const p of lista) produtos.push(para_produto(p));
        return produtos;
      },

      async meus() {
        const lista = await chamar<api_produto[]>("GET", "/minha-loja/produtos");
        const produtos: Produto[] = [];
        for(const p of lista) produtos.push(para_produto(p));
        return produtos;
      },

      async criar(d) {
        return para_produto(await chamar<api_produto>("POST", "/minha-loja/produtos", corpo_do_produto(d)));
      },

      async editar(id, d) {
        return para_produto(await chamar<api_produto>("PUT", "/minha-loja/produtos/" + id, corpo_do_produto(d)));
      },

      //pausar e reativar usam o serviço da Helo lá na API
      async pausar(id) {
        return para_produto(await chamar<api_produto>("POST", "/minha-loja/produtos/" + id + "/pausar"));
      },

      async reativar(id) {
        return para_produto(await chamar<api_produto>("POST", "/minha-loja/produtos/" + id + "/reativar"));
      },

      async remover(id) {
        await chamar("DELETE", "/minha-loja/produtos/" + id);
      },

      async ajustarEstoque(id, delta) {
        return para_produto(await chamar<api_produto>("POST", "/minha-loja/produtos/" + id + "/estoque", { delta }));
      },
    },

    busca: {
      async buscar(f) {
        const lista = await chamar<api_produto[]>("GET", "/produtos" + query_da_busca(f));
        const produtos: ProdutoComVendedor[] = [];
        for(const p of lista) produtos.push(para_produto_com_vendedor(p));
        return produtos;
      },

      //vendedores com algum produto disponível agora
      async vendedoresAtivosAgora() {

        const lista = await chamar<api_produto[]>("GET", "/produtos?disponivelAgora=true");
        const por_vendedor = new Map<string, api_produto[]>();

        for(const p of lista) {
          por_vendedor.set(p.vendedor.id, [...(por_vendedor.get(p.vendedor.id) ?? []), p]);
        }

        const vendedores: UsuarioPublico[] = [];

        for(const produtos of por_vendedor.values()) {
          vendedores.push(para_usuario_publico(produtos[0].vendedor, pontos_dos_produtos(produtos)));
        }

        return vendedores;
      },

      async vendedor(id) {
        const v = await chamar<api_vendedor>("GET", "/vendedores/" + id);
        const produtos = await chamar<api_produto[]>("GET", "/vendedores/" + id + "/produtos");
        return para_usuario_publico(v, pontos_dos_produtos(produtos));
      },
    },

    reservas: {
      async minhas() {
        const lista = await chamar<api_reserva[]>("GET", "/reservas");
        const reservas: ReservaDetalhada[] = [];
        for(const r of lista) reservas.push(para_reserva(r));
        return reservas;
      },

      async recebidas() {
        const lista = await chamar<api_reserva[]>("GET", "/minha-loja/reservas");
        const reservas: ReservaDetalhada[] = [];
        for(const r of lista) reservas.push(para_reserva(r));
        return reservas;
      },

      async obter(id) {
        return para_reserva(await chamar<api_reserva>("GET", "/reservas/" + id));
      },

      async reservar(d) {
        const r = await chamar<api_reserva>("POST", "/reservas", { produtoId: d.produtoId, quantidade: d.quantidade, horario: d.horario, observacao: d.observacao });
        return para_reserva(r);
      },

      async confirmar(id) {
        return para_reserva(await chamar<api_reserva>("POST", "/reservas/" + id + "/confirmar"));
      },

      //recusar = o vendedor cancela
      async recusar(id) {
        return para_reserva(await chamar<api_reserva>("POST", "/reservas/" + id + "/cancelar"));
      },

      async cancelar(id) {
        return para_reserva(await chamar<api_reserva>("POST", "/reservas/" + id + "/cancelar"));
      },

      //só o vendedor: marca como paga
      //o comprador confirma o recebimento (confirmar_compra do Eduardo, lá na API)
      async confirmarRecebimento(id) {
        return para_reserva(await chamar<api_reserva>("POST", "/reservas/" + id + "/confirmar-recebimento"));
      },
    },

    chat: {
      async listar() {
        const lista = await chamar<api_conversa[]>("GET", "/conversas");
        const conversas: ResumoConversa[] = [];
        for(const c of lista) conversas.push(para_resumo_conversa(c));
        return conversas;
      },

      async obter(id): Promise<ConversaDetalhada> {

        const c = await chamar<api_conversa>("GET", "/conversas/" + id);
        const mensagens: Mensagem[] = [];

        for(const m of c.mensagens ?? []) mensagens.push(para_mensagem(m));

        const resumo = para_resumo_conversa(c);

        return { id: resumo.id, outro: resumo.outro, atualizadaEm: resumo.atualizadaEm, contexto: resumo.contexto, mensagens };
      },

      //com produto: conversa com o vendedor sobre ele. sem produto: conversa direta
      async abrir(outro_id, contexto) {
        const corpo = contexto?.produtoId ? { produtoId: contexto.produtoId } : { outroId: outro_id };
        const c = await chamar<api_conversa>("POST", "/conversas", corpo);
        return c.id;
      },

      async enviar(conversa_id, texto) {
        await chamar("POST", "/conversas/" + conversa_id + "/mensagens", { texto });
      },

      async marcarComoLidas(conversa_id) {
        await chamar("POST", "/conversas/" + conversa_id + "/lidas");
      },

      async totalNaoLidas() {
        const r = await chamar<{ total: number }>("GET", "/conversas/nao-lidas");
        return r.total;
      },
    },

    vendedor: {
      async resumo(): Promise<ResumoVendedor> {
        const r = await chamar<ResumoVendedor>("GET", "/minha-loja/resumo");
        return {
          reservasPendentes: r.reservasPendentes,
          reservasConfirmadas: r.reservasConfirmadas,
          vendidasHoje: r.vendidasHoje,
          faturamentoHoje: r.faturamentoHoje,
          produtosAtivos: r.produtosAtivos,
          produtosEsgotados: r.produtosEsgotados,
        };
      },

      //relatório de clientes: quem calcula é a classe da Ellen lá na API
      async relatorio(): Promise<RelatorioClientes> {
        const r = await chamar<api_relatorio>("GET", "/minha-loja/relatorio");
        const fieis = new Set(r.clientesFieis);
        const inativos = new Set(r.clientesInativos);
        return {
          clientes: r.clientes.map((c) => ({
            ...c,
            fotoUrl: c.fotoUrl ?? undefined,
            ultimaCompra: c.ultimaCompra ?? "",
            fiel: fieis.has(c.id),
            inativo: inativos.has(c.id),
          })),
          horariosCompra: r.horariosCompra,
          taxaCancelamento: r.taxaCancelamento,
          produtosVendidosJuntos: r.produtosVendidosJuntos,
        };
      },

      //os "pontos" são os horários dos meus produtos (só leitura por enquanto)
      async pontos() {
        return pontos_dos_produtos(await chamar<api_produto[]>("GET", "/minha-loja/produtos"));
      },

      salvarPonto: async () => nao_disponivel(),
      removerPonto: async () => nao_disponivel(),
      editarLoja: async () => nao_disponivel(),
    },
  };
}

