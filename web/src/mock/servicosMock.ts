/**
 * Implementação em memória dos serviços, persistida em localStorage.
 * Aplica as regras de negócio da seção 4 do planejamento para que as telas
 * se comportem como se houvesse um back-end real.
 */
import {
  CondicaoItem,
  STATUS_RESERVA_ATIVOS,
  StatusProduto,
  StatusReserva,
  TipoProduto,
} from "../dominio/enums";
import {
  ConflitoHorarioError,
  EmailInvalidoError,
  ErroDominio,
  EstoqueInsuficienteError,
  NaoAutorizadoError,
  NaoEncontradoError,
} from "../dominio/erros";
import {
  algumPontoAtivo,
  disponivelParaCompra,
  emailValido,
  podeSerReservado,
  pontosConflitam,
  PRAZO_EXPIRACAO_RESERVA_MS,
  statusAposEstoque,
} from "../dominio/regras";
import type {
  ConversaDetalhada,
  Id,
  PontoDeVenda,
  Produto,
  ProdutoComVendedor,
  Reserva,
  ReservaDetalhada,
  ResumoConversa,
  Usuario,
  UsuarioPublico,
} from "../dominio/tipos";
import type { Servicos } from "../servicos/contratos";
import { avisar } from "../utils/avisos";
import { type BancoMock, gerarSeed, hashSenha, type UsuarioMock, VERSAO_BANCO } from "./seed";

const CHAVE_BANCO = "unifood:banco";
const CHAVE_SESSAO = "unifood:sessao";

// ---------------- infraestrutura ----------------

let banco: BancoMock | null = null;

function lerStorage(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravarStorage(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    /* modo privado / storage bloqueado: segue só em memória */
  }
}

async function db(): Promise<BancoMock> {
  if (banco) return banco;
  const salvo = lerStorage(CHAVE_BANCO);
  if (salvo) {
    try {
      const b = JSON.parse(salvo) as BancoMock;
      if (b.versao === VERSAO_BANCO) banco = b;
    } catch {
      /* seed abaixo */
    }
  }
  if (!banco) {
    banco = await gerarSeed();
    salvar();
  }
  return banco;
}

function salvar() {
  if (banco) gravarStorage(CHAVE_BANCO, JSON.stringify(banco));
}

/** Simula latência de rede para os estados de carregamento aparecerem. */
const latencia = (ms = 180 + Math.random() * 260) => new Promise((r) => setTimeout(r, ms));

const uid = (prefixo: string) => `${prefixo}-${crypto.randomUUID().slice(0, 8)}`;
const agoraIso = () => new Date().toISOString();

function idSessao(): Id | null {
  return lerStorage(CHAVE_SESSAO);
}

async function eu(): Promise<UsuarioMock> {
  const b = await db();
  const id = idSessao();
  const u = b.usuarios.find((x) => x.id === id);
  if (!u || !u.emailVerificado) throw new NaoAutorizadoError("Faça login para continuar.");
  return u;
}

function publico(u: UsuarioMock): UsuarioPublico {
  return {
    id: u.id,
    nome: u.nome,
    curso: u.curso,
    campus: u.campus,
    fotoUrl: u.fotoUrl,
    numeroDeVendas: u.numeroDeVendas,
    perfilVendedor: u.perfilVendedor,
  };
}

function privado(u: UsuarioMock): Usuario {
  // remove segredos antes de entregar à interface
  const { senhaHash: _h, salt: _s, codigoVerificacao: _c, ...resto } = u;
  return resto;
}

function usuarioPorId(b: BancoMock, id: Id): UsuarioMock {
  const u = b.usuarios.find((x) => x.id === id);
  if (!u) throw new NaoEncontradoError("Usuário");
  return u;
}

function produtoPorId(b: BancoMock, id: Id): Produto {
  const p = b.produtos.find((x) => x.id === id);
  if (!p || p.status === StatusProduto.REMOVIDO) throw new NaoEncontradoError("Produto");
  return p;
}

function reporEstoque(p: Produto, qtd: number) {
  p.estoque += qtd;
  p.status = statusAposEstoque(p);
}

function reduzirEstoque(p: Produto, qtd: number) {
  if (qtd <= 0) throw new ErroDominio("Quantidade inválida.", "QUANTIDADE_INVALIDA");
  if (p.estoque < qtd) throw new EstoqueInsuficienteError(p.estoque);
  p.estoque -= qtd;
  p.status = statusAposEstoque(p);
}

/** Regra 6: reservas PENDENTES vencidas expiram e devolvem o estoque. */
function processarExpiracoes(b: BancoMock) {
  const agora = Date.now();
  let mudou = false;
  for (const r of b.reservas) {
    if (r.status === StatusReserva.PENDENTE && Date.parse(r.expiraEm) <= agora) {
      r.status = StatusReserva.EXPIRADA;
      r.atualizadaEm = agoraIso();
      const p = b.produtos.find((x) => x.id === r.produtoId);
      if (p) reporEstoque(p, r.quantidade);
      mudou = true;
    }
  }
  if (mudou) salvar();
}

function detalhar(b: BancoMock, r: Reserva): ReservaDetalhada {
  const vendedor = usuarioPorId(b, r.vendedorId);
  const produto = b.produtos.find((x) => x.id === r.produtoId);
  if (!produto) throw new NaoEncontradoError("Produto");
  const ponto =
    vendedor.perfilVendedor?.pontosDeVenda.find((p) => p.id === r.pontoDeRetiradaId) ??
    ({ id: r.pontoDeRetiradaId, local: "Ponto removido", dias: [], horaInicio: "00:00", horaFim: "00:00" } satisfies PontoDeVenda);
  const conversa = b.conversas.find((c) => c.contexto?.tipo === "RESERVA" && c.contexto.reservaId === r.id);
  return {
    ...r,
    produto,
    cliente: publico(usuarioPorId(b, r.clienteId)),
    vendedor: publico(vendedor),
    pontoDeRetirada: ponto,
    conversaId: conversa?.id,
  };
}

function comVendedor(b: BancoMock, p: Produto): ProdutoComVendedor {
  return { ...p, vendedor: publico(usuarioPorId(b, p.vendedorId)) };
}

function mensagemDeSistema(b: BancoMock, r: Reserva, autorId: Id, texto: string) {
  let c = b.conversas.find((x) => x.contexto?.tipo === "RESERVA" && x.contexto.reservaId === r.id);
  if (!c) {
    c = {
      id: uid("c"),
      participantes: [r.clienteId, r.vendedorId],
      contexto: { tipo: "RESERVA", reservaId: r.id },
      mensagens: [],
      atualizadaEm: agoraIso(),
    };
    b.conversas.push(c);
  }
  c.mensagens.push({ id: uid("m"), autorId, texto, enviadaEm: agoraIso(), lida: false });
  c.atualizadaEm = agoraIso();
}

// ---------------- respostas automáticas (só no mock) ----------------

const RESPOSTAS = [
  "Combinado! 👍",
  "Pode ser sim, te espero lá.",
  "Perfeito, já separei pra você.",
  "Opa, vou chegar uns 5 min antes.",
  "Fechado! Qualquer coisa me chama aqui.",
];

function agendarResposta(conversaId: Id, autorId: Id) {
  setTimeout(async () => {
    const b = await db();
    const c = b.conversas.find((x) => x.id === conversaId);
    if (!c) return;
    c.mensagens.push({
      id: uid("m"),
      autorId,
      texto: RESPOSTAS[Math.floor(Math.random() * RESPOSTAS.length)]!,
      enviadaEm: agoraIso(),
      lida: false,
    });
    c.atualizadaEm = agoraIso();
    // marca as minhas como lidas (o outro "leu")
    for (const m of c.mensagens) if (m.autorId !== autorId) m.lida = true;
    salvar();
  }, 2500 + Math.random() * 2000);
}

// ---------------- serviços ----------------

export function criarServicosMock(): Servicos {
  return {
    auth: {
      async usuarioAtual() {
        const b = await db();
        const u = b.usuarios.find((x) => x.id === idSessao());
        return u && u.emailVerificado ? privado(u) : null;
      },

      async entrar(email, senha) {
        await latencia();
        const b = await db();
        const e = email.trim().toLowerCase();
        const u = b.usuarios.find((x) => x.email === e);
        if (!u || (await hashSenha(senha, u.salt)) !== u.senhaHash) {
          throw new ErroDominio("E-mail ou senha incorretos.", "CREDENCIAIS");
        }
        if (!u.emailVerificado) {
          throw new ErroDominio("Confirme seu e-mail antes de entrar.", "EMAIL_NAO_VERIFICADO");
        }
        gravarStorage(CHAVE_SESSAO, u.id);
        return privado(u);
      },

      async cadastrar(dados) {
        await latencia();
        const b = await db();
        const email = dados.email.trim().toLowerCase();
        if (!emailValido(email)) throw new EmailInvalidoError();
        if (dados.senha.length < 8) throw new ErroDominio("A senha precisa ter pelo menos 8 caracteres.", "SENHA_CURTA");
        const existente = b.usuarios.find((x) => x.email === email);
        if (existente?.emailVerificado) throw new ErroDominio("Já existe uma conta com esse e-mail.", "EMAIL_EM_USO");
        const salt = crypto.randomUUID();
        const novo: UsuarioMock = {
          id: existente?.id ?? uid("u"),
          nome: dados.nome.trim(),
          email,
          curso: dados.curso,
          campus: dados.campus,
          fotoUrl: dados.fotoUrl,
          emailVerificado: false,
          numeroDeCompras: 0,
          numeroDeVendas: 0,
          senhaHash: await hashSenha(dados.senha, salt),
          salt,
        };
        if (existente) Object.assign(existente, novo);
        else b.usuarios.push(novo);
        enviarCodigo(novo);
        salvar();
        return { email };
      },

      async verificarEmail(email, codigo) {
        await latencia();
        const b = await db();
        const u = b.usuarios.find((x) => x.email === email.trim().toLowerCase());
        if (!u) throw new NaoEncontradoError("Conta");
        const cv = u.codigoVerificacao;
        if (!cv || cv.expiraEm < Date.now()) throw new ErroDominio("Código expirado. Peça um novo.", "CODIGO_EXPIRADO");
        if (cv.codigo !== codigo) throw new ErroDominio("Código incorreto.", "CODIGO_INCORRETO");
        u.emailVerificado = true;
        u.codigoVerificacao = undefined;
        gravarStorage(CHAVE_SESSAO, u.id);
        salvar();
        return privado(u);
      },

      async reenviarCodigo(email) {
        await latencia();
        const b = await db();
        const u = b.usuarios.find((x) => x.email === email.trim().toLowerCase());
        if (!u) throw new NaoEncontradoError("Conta");
        enviarCodigo(u);
        salvar();
      },

      async sair() {
        gravarStorage(CHAVE_SESSAO, null);
      },

      async editarPerfil(dados) {
        await latencia();
        const u = await eu();
        Object.assign(u, { nome: dados.nome.trim(), curso: dados.curso, campus: dados.campus, telefone: dados.telefone, fotoUrl: dados.fotoUrl ?? u.fotoUrl });
        salvar();
        return privado(u);
      },

      async ativarPerfilVendedor(nomeLoja, bio) {
        await latencia();
        const u = await eu();
        if (!u.perfilVendedor) {
          u.perfilVendedor = { nomeLoja: nomeLoja.trim(), bio, pontosDeVenda: [], avaliacao: 0, ativadoEm: agoraIso() };
          salvar();
        }
        return privado(u);
      },
    },

    produtos: {
      async obter(id) {
        await latencia();
        const b = await db();
        return comVendedor(b, produtoPorId(b, id));
      },
      async doVendedor(vendedorId) {
        await latencia();
        const b = await db();
        return b.produtos.filter((p) => p.vendedorId === vendedorId && p.status !== StatusProduto.REMOVIDO && p.status !== StatusProduto.PAUSADO);
      },
      async meus() {
        await latencia();
        const b = await db();
        const u = await eu();
        processarExpiracoes(b);
        return b.produtos.filter((p) => p.vendedorId === u.id && p.status !== StatusProduto.REMOVIDO);
      },
      async criar(dados) {
        await latencia();
        const b = await db();
        const u = await eu();
        if (!u.perfilVendedor) throw new NaoAutorizadoError("Ative o perfil de vendedor primeiro.");
        validarProduto(dados);
        const novo = {
          ...dados,
          ...(dados.tipo === TipoProduto.ITEM ? { condicao: dados.condicao ?? CondicaoItem.USADO } : {}),
          id: uid("pr"),
          vendedorId: u.id,
          criadoEm: agoraIso(),
          status: StatusProduto.ATIVO,
        } as Produto;
        novo.status = statusAposEstoque(novo);
        b.produtos.unshift(novo);
        salvar();
        return novo;
      },
      async editar(id, dados) {
        await latencia();
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, id);
        if (p.vendedorId !== u.id) throw new NaoAutorizadoError();
        validarProduto(dados);
        const statusAnterior = p.status;
        Object.assign(p, dados);
        p.status = statusAnterior === StatusProduto.PAUSADO ? StatusProduto.PAUSADO : statusAposEstoque({ ...p, status: StatusProduto.ATIVO });
        salvar();
        return p;
      },
      async pausar(id) {
        await latencia(150);
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, id);
        if (p.vendedorId !== u.id) throw new NaoAutorizadoError();
        p.status = StatusProduto.PAUSADO;
        salvar();
        return p;
      },
      async reativar(id) {
        await latencia(150);
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, id);
        if (p.vendedorId !== u.id) throw new NaoAutorizadoError();
        p.status = StatusProduto.ATIVO;
        p.status = statusAposEstoque(p);
        salvar();
        return p;
      },
      async remover(id) {
        await latencia();
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, id);
        if (p.vendedorId !== u.id) throw new NaoAutorizadoError();
        p.status = StatusProduto.REMOVIDO;
        salvar();
      },
      async ajustarEstoque(id, delta) {
        await latencia(120);
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, id);
        if (p.vendedorId !== u.id) throw new NaoAutorizadoError();
        if (p.estoque + delta < 0) throw new ErroDominio("O estoque não pode ficar negativo.", "ESTOQUE_NEGATIVO");
        p.estoque += delta;
        p.status = statusAposEstoque(p);
        salvar();
        return p;
      },
    },

    busca: {
      async buscar(f) {
        await latencia();
        const b = await db();
        processarExpiracoes(b);
        const texto = f.texto?.trim().toLowerCase();
        let lista = b.produtos.filter((p) => p.status === StatusProduto.ATIVO || p.status === StatusProduto.ESGOTADO);
        if (f.tipo) lista = lista.filter((p) => p.tipo === f.tipo);
        if (f.categorias?.length) lista = lista.filter((p) => f.categorias!.includes(p.categoria));
        if (f.precoMin != null) lista = lista.filter((p) => p.preco >= f.precoMin!);
        if (f.precoMax != null) lista = lista.filter((p) => p.preco <= f.precoMax!);
        if (f.vendedorId) lista = lista.filter((p) => p.vendedorId === f.vendedorId);
        if (texto) {
          lista = lista.filter((p) => {
            const loja = usuarioPorId(b, p.vendedorId).perfilVendedor?.nomeLoja ?? "";
            return `${p.titulo} ${p.descricao} ${loja}`.toLowerCase().includes(texto);
          });
        }
        if (f.disponivelAgora) {
          lista = lista.filter((p) => {
            const v = usuarioPorId(b, p.vendedorId);
            return disponivelParaCompra(p) && !!algumPontoAtivo(v.perfilVendedor?.pontosDeVenda ?? []);
          });
        }
        const ordem = f.ordenarPor ?? "RELEVANCIA";
        lista = [...lista].sort((a, c) => {
          // esgotados sempre por último
          const esg = Number(a.estoque === 0) - Number(c.estoque === 0);
          if (esg !== 0) return esg;
          if (ordem === "MENOR_PRECO") return a.preco - c.preco;
          if (ordem === "MAIOR_PRECO") return c.preco - a.preco;
          if (ordem === "RECENTES") return Date.parse(c.criadoEm) - Date.parse(a.criadoEm);
          return 0;
        });
        return lista.map((p) => comVendedor(b, p));
      },
      async vendedoresAtivosAgora() {
        await latencia();
        const b = await db();
        return b.usuarios
          .filter((u) => u.perfilVendedor && algumPontoAtivo(u.perfilVendedor.pontosDeVenda))
          .map(publico);
      },
      async vendedor(id) {
        await latencia();
        const b = await db();
        const u = usuarioPorId(b, id);
        if (!u.perfilVendedor) throw new NaoEncontradoError("Loja");
        return publico(u);
      },
    },

    reservas: {
      async minhas() {
        await latencia();
        const b = await db();
        const u = await eu();
        processarExpiracoes(b);
        return b.reservas
          .filter((r) => r.clienteId === u.id)
          .sort((a, c) => Date.parse(c.criadaEm) - Date.parse(a.criadaEm))
          .map((r) => detalhar(b, r));
      },
      async recebidas() {
        await latencia();
        const b = await db();
        const u = await eu();
        processarExpiracoes(b);
        return b.reservas
          .filter((r) => r.vendedorId === u.id)
          .sort((a, c) => Date.parse(c.criadaEm) - Date.parse(a.criadaEm))
          .map((r) => detalhar(b, r));
      },
      async obter(id) {
        await latencia();
        const b = await db();
        const u = await eu();
        processarExpiracoes(b);
        const r = b.reservas.find((x) => x.id === id);
        if (!r) throw new NaoEncontradoError("Reserva");
        if (r.clienteId !== u.id && r.vendedorId !== u.id) throw new NaoAutorizadoError();
        return detalhar(b, r);
      },
      async reservar(d) {
        await latencia();
        const b = await db();
        const u = await eu();
        const p = produtoPorId(b, d.produtoId);
        if (p.vendedorId === u.id) throw new ErroDominio("Você não pode reservar o próprio produto.", "PROPRIO_PRODUTO"); // regra 5
        if (!podeSerReservado(p)) throw new ErroDominio("Esse item não usa reserva: combine pelo chat.", "NAO_RESERVAVEL");
        if (p.status !== StatusProduto.ATIVO) throw new ErroDominio("Esse produto não está disponível agora.", "INDISPONIVEL"); // regra 4
        const vendedor = usuarioPorId(b, p.vendedorId);
        if (!vendedor.perfilVendedor?.pontosDeVenda.some((x) => x.id === d.pontoDeRetiradaId)) {
          throw new ErroDominio("Escolha um ponto de retirada do vendedor.", "PONTO_INVALIDO");
        }
        reduzirEstoque(p, d.quantidade); // regra 3
        const agora = Date.now();
        const r: Reserva = {
          id: uid("r"),
          produtoId: p.id,
          clienteId: u.id,
          vendedorId: p.vendedorId,
          quantidade: d.quantidade,
          precoUnitario: p.preco,
          pontoDeRetiradaId: d.pontoDeRetiradaId,
          horario: d.horario,
          observacao: d.observacao?.trim() || undefined,
          status: StatusReserva.PENDENTE,
          criadaEm: new Date(agora).toISOString(),
          expiraEm: new Date(agora + PRAZO_EXPIRACAO_RESERVA_MS).toISOString(),
          atualizadaEm: new Date(agora).toISOString(),
        };
        b.reservas.push(r);
        mensagemDeSistema(b, r, u.id, `Reservei ${d.quantidade}× ${p.titulo}.${r.observacao ? ` Obs.: ${r.observacao}` : ""}`);
        salvar();
        return detalhar(b, r);
      },
      async confirmar(id) {
        return transicionar(id, "VENDEDOR", [StatusReserva.PENDENTE], StatusReserva.CONFIRMADA, "Reserva confirmada ✅ Te vejo no ponto de retirada!");
      },
      async recusar(id) {
        return transicionar(id, "VENDEDOR", [StatusReserva.PENDENTE], StatusReserva.RECUSADA, "Não vou conseguir atender essa reserva, desculpa!");
      },
      async cancelar(id) {
        const b = await db();
        const u = await eu();
        const r = b.reservas.find((x) => x.id === id);
        const quem = r?.vendedorId === u.id ? "VENDEDOR" : "CLIENTE";
        return transicionar(id, quem, [...STATUS_RESERVA_ATIVOS], StatusReserva.CANCELADA, "Reserva cancelada.");
      },
      async concluir(id) {
        return transicionar(id, "VENDEDOR", [StatusReserva.CONFIRMADA], StatusReserva.CONCLUIDA, "Retirada concluída. Obrigado! 💛");
      },
    },

    chat: {
      async listar() {
        await latencia(120);
        const b = await db();
        const u = await eu();
        return b.conversas
          .filter((c) => c.participantes.includes(u.id))
          .sort((a, c) => Date.parse(c.atualizadaEm) - Date.parse(a.atualizadaEm))
          .map((c): ResumoConversa => {
            const outroId = c.participantes.find((x) => x !== u.id)!;
            return {
              id: c.id,
              outro: publico(usuarioPorId(b, outroId)),
              ultimaMensagem: c.mensagens.at(-1),
              naoLidas: c.mensagens.filter((m) => m.autorId !== u.id && !m.lida).length,
              atualizadaEm: c.atualizadaEm,
              contexto: resolverContexto(b, c.contexto),
            };
          });
      },
      async obter(id) {
        await latencia(120);
        const b = await db();
        const u = await eu();
        const c = b.conversas.find((x) => x.id === id);
        if (!c) throw new NaoEncontradoError("Conversa");
        if (!c.participantes.includes(u.id)) throw new NaoAutorizadoError(); // regra 7
        const outroId = c.participantes.find((x) => x !== u.id)!;
        return {
          id: c.id,
          outro: publico(usuarioPorId(b, outroId)),
          atualizadaEm: c.atualizadaEm,
          contexto: resolverContexto(b, c.contexto),
          mensagens: c.mensagens,
        } satisfies ConversaDetalhada;
      },
      async abrir(outroId, ctx) {
        await latencia(150);
        const b = await db();
        const u = await eu();
        if (outroId === u.id) throw new ErroDominio("Você não pode conversar consigo mesmo.", "MESMO_USUARIO");
        const contexto = ctx?.reservaId
          ? ({ tipo: "RESERVA", reservaId: ctx.reservaId } as const)
          : ctx?.produtoId
            ? ({ tipo: "PRODUTO", produtoId: ctx.produtoId } as const)
            : undefined;
        const existente = b.conversas.find(
          (c) =>
            c.participantes.includes(u.id) &&
            c.participantes.includes(outroId) &&
            JSON.stringify(c.contexto ?? null) === JSON.stringify(contexto ?? null),
        );
        if (existente) return existente.id;
        const nova = { id: uid("c"), participantes: [u.id, outroId] as [Id, Id], contexto, mensagens: [], atualizadaEm: agoraIso() };
        b.conversas.push(nova);
        salvar();
        return nova.id;
      },
      async enviar(conversaId, texto) {
        await latencia(100);
        const b = await db();
        const u = await eu();
        const c = b.conversas.find((x) => x.id === conversaId);
        if (!c || !c.participantes.includes(u.id)) throw new NaoAutorizadoError();
        const t = texto.trim();
        if (!t) return;
        c.mensagens.push({ id: uid("m"), autorId: u.id, texto: t.slice(0, 1000), enviadaEm: agoraIso(), lida: false });
        c.atualizadaEm = agoraIso();
        salvar();
        agendarResposta(c.id, c.participantes.find((x) => x !== u.id)!);
      },
      async marcarComoLidas(conversaId) {
        const b = await db();
        const u = await eu();
        const c = b.conversas.find((x) => x.id === conversaId);
        if (!c) return;
        let mudou = false;
        for (const m of c.mensagens) {
          if (m.autorId !== u.id && !m.lida) {
            m.lida = true;
            mudou = true;
          }
        }
        if (mudou) salvar();
      },
      async totalNaoLidas() {
        const b = await db();
        const id = idSessao();
        if (!id) return 0;
        return b.conversas
          .filter((c) => c.participantes.includes(id))
          .reduce((t, c) => t + c.mensagens.filter((m) => m.autorId !== id && !m.lida).length, 0);
      },
    },

    vendedor: {
      //versão simplificada do relatório da Ellen, só pra rodar sem a API (no mock cada reserva é um pedido)
      async relatorio() {
        await latencia();
        const b = await db();
        const u = await eu();
        const minhas = b.reservas.filter((r) => r.vendedorId === u.id);
        const concluidas = minhas.filter((r) => r.status === StatusReserva.CONCLUIDA);
        const canceladas = minhas.filter((r) => r.status === StatusReserva.CANCELADA || r.status === StatusReserva.RECUSADA).length;
        const dia = 24 * 60 * 60 * 1000;
        const porCliente = new Map<string, typeof concluidas>();
        for (const r of concluidas) porCliente.set(r.clienteId, [...(porCliente.get(r.clienteId) ?? []), r]);
        const clientes = [...porCliente.entries()].map(([id, rs]) => {
          const cli = b.usuarios.find((x) => x.id === id);
          const valorTotal = rs.reduce((t, r) => t + r.quantidade * r.precoUnitario, 0);
          const ultima = Math.max(...rs.map((r) => new Date(r.atualizadaEm).getTime()));
          const dias = (Date.now() - ultima) / dia;
          const prefs = new Map<string, number>();
          for (const r of rs) {
            const nome = b.produtos.find((p) => p.id === r.produtoId)?.titulo ?? "Produto";
            prefs.set(nome, (prefs.get(nome) ?? 0) + r.quantidade);
          }
          return {
            id,
            nome: cli?.nome ?? "Cliente",
            fotoUrl: cli?.fotoUrl,
            pedidos: rs.length,
            valorTotal,
            ultimaCompra: new Date(ultima).toISOString(),
            ticketMedio: valorTotal / rs.length,
            score: Math.min(100, Math.round(Math.min(rs.length * 10, 50) + Math.min(valorTotal / 20, 30) + (dias <= 30 ? 20 : dias <= 60 ? 10 : 0))),
            produtosPreferidos: [...prefs.entries()].map(([nome, quantidade]) => ({ nome, quantidade })).sort((a, b) => b.quantidade - a.quantidade),
            fiel: rs.length >= 3,
            inativo: dias >= 30,
          };
        }).sort((a, b) => b.valorTotal - a.valorTotal);
        const horas = new Map<number, number>();
        for (const r of concluidas) {
          const h = new Date(r.criadaEm).getHours();
          horas.set(h, (horas.get(h) ?? 0) + 1);
        }
        const total = concluidas.length + canceladas;
        return {
          clientes,
          horariosCompra: [...horas.entries()].map(([hora, quantidade]) => ({ hora, quantidade })).sort((a, b) => b.quantidade - a.quantidade),
          taxaCancelamento: total ? (canceladas / total) * 100 : 0,
          produtosVendidosJuntos: [],
        };
      },
      async resumo() {
        await latencia();
        const b = await db();
        const u = await eu();
        processarExpiracoes(b);
        const minhas = b.reservas.filter((r) => r.vendedorId === u.id);
        const hoje = new Date().toDateString();
        const concluidasHoje = minhas.filter((r) => r.status === StatusReserva.CONCLUIDA && new Date(r.atualizadaEm).toDateString() === hoje);
        const meus = b.produtos.filter((p) => p.vendedorId === u.id);
        return {
          reservasPendentes: minhas.filter((r) => r.status === StatusReserva.PENDENTE).length,
          reservasConfirmadas: minhas.filter((r) => r.status === StatusReserva.CONFIRMADA).length,
          vendidasHoje: concluidasHoje.reduce((t, r) => t + r.quantidade, 0),
          faturamentoHoje: concluidasHoje.reduce((t, r) => t + r.quantidade * r.precoUnitario, 0),
          produtosAtivos: meus.filter((p) => p.status === StatusProduto.ATIVO).length,
          produtosEsgotados: meus.filter((p) => p.status === StatusProduto.ESGOTADO).length,
        };
      },
      async pontos() {
        await latencia();
        const u = await eu();
        return u.perfilVendedor?.pontosDeVenda ?? [];
      },
      async salvarPonto(ponto) {
        await latencia();
        const u = await eu();
        const pv = u.perfilVendedor;
        if (!pv) throw new NaoAutorizadoError("Ative o perfil de vendedor primeiro.");
        if (!ponto.local.trim()) throw new ErroDominio("Informe o local.", "LOCAL_VAZIO");
        if (!ponto.dias.length) throw new ErroDominio("Escolha pelo menos um dia.", "SEM_DIAS");
        if (ponto.horaInicio >= ponto.horaFim) throw new ErroDominio("O horário final deve ser depois do inicial.", "HORARIO_INVALIDO");
        const outros = pv.pontosDeVenda.filter((p) => p.id !== ponto.id);
        if (outros.some((o) => pontosConflitam(o, ponto))) throw new ConflitoHorarioError(); // regra 8
        const salvo: PontoDeVenda = { ...ponto, local: ponto.local.trim(), id: ponto.id ?? uid("p") };
        pv.pontosDeVenda = ponto.id ? pv.pontosDeVenda.map((p) => (p.id === ponto.id ? salvo : p)) : [...pv.pontosDeVenda, salvo];
        salvar();
        return salvo;
      },
      async removerPonto(id) {
        await latencia();
        const u = await eu();
        if (!u.perfilVendedor) return;
        u.perfilVendedor.pontosDeVenda = u.perfilVendedor.pontosDeVenda.filter((p) => p.id !== id);
        salvar();
      },
      async editarLoja(dados) {
        await latencia();
        const u = await eu();
        if (!u.perfilVendedor) throw new NaoAutorizadoError();
        Object.assign(u.perfilVendedor, dados);
        salvar();
      },
    },
  };
}

function validarProduto(d: { titulo: string; preco: number; estoque: number; fotoUrl: string }) {
  if (!d.titulo.trim()) throw new ErroDominio("Informe o título.", "TITULO_VAZIO");
  if (!d.fotoUrl) throw new ErroDominio("A foto é obrigatória.", "SEM_FOTO"); // regra 2
  if (!(d.preco > 0)) throw new ErroDominio("O preço precisa ser maior que zero.", "PRECO_INVALIDO");
  if (d.estoque < 0 || !Number.isInteger(d.estoque)) throw new ErroDominio("Estoque inválido.", "ESTOQUE_INVALIDO");
}

function resolverContexto(b: BancoMock, ctx: BancoMock["conversas"][number]["contexto"]): ResumoConversa["contexto"] {
  if (!ctx) return undefined;
  if (ctx.tipo === "PRODUTO") {
    const p = b.produtos.find((x) => x.id === ctx.produtoId);
    return p ? { tipo: "PRODUTO", produto: p } : undefined;
  }
  const r = b.reservas.find((x) => x.id === ctx.reservaId);
  return r ? { tipo: "RESERVA", reserva: detalhar(b, r) } : undefined;
}

async function transicionar(
  id: Id,
  quem: "CLIENTE" | "VENDEDOR",
  de: StatusReserva[],
  para: StatusReserva,
  aviso: string,
): Promise<ReservaDetalhada> {
  await latencia();
  const b = await db();
  const u = await eu();
  processarExpiracoes(b);
  const r = b.reservas.find((x) => x.id === id);
  if (!r) throw new NaoEncontradoError("Reserva");
  const dono = quem === "VENDEDOR" ? r.vendedorId : r.clienteId;
  if (dono !== u.id) throw new NaoAutorizadoError();
  if (!de.includes(r.status)) throw new ErroDominio("Essa reserva não pode mais ser alterada.", "TRANSICAO_INVALIDA");
  r.status = para;
  r.atualizadaEm = agoraIso();
  if (para === StatusReserva.CANCELADA) r.canceladaPor = quem;
  // regra 6: recusar/cancelar devolve o estoque
  if (para === StatusReserva.RECUSADA || para === StatusReserva.CANCELADA) {
    const p = b.produtos.find((x) => x.id === r.produtoId);
    if (p) reporEstoque(p, r.quantidade);
  }
  if (para === StatusReserva.CONCLUIDA) {
    usuarioPorId(b, r.vendedorId).numeroDeVendas += r.quantidade;
    usuarioPorId(b, r.clienteId).numeroDeCompras += 1;
  }
  mensagemDeSistema(b, r, u.id, aviso);
  salvar();
  return detalhar(b, r);
}

function enviarCodigo(u: UsuarioMock) {
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
  u.codigoVerificacao = { codigo, expiraEm: Date.now() + 15 * 60_000 };
  // No back-end real isso vai por e-mail (Nodemailer). Aqui mostramos na tela.
  console.info(`[Unifood mock] código de verificação para ${u.email}: ${codigo}`);
  avisar({ tipo: "info", titulo: "E-mail simulado", texto: `Seu código de verificação é ${codigo}`, duracao: 12000 });
}

/** Apaga os dados locais e volta ao seed (útil em demonstrações). */
export function resetarMock() {
  gravarStorage(CHAVE_BANCO, null);
  gravarStorage(CHAVE_SESSAO, null);
  banco = null;
}
