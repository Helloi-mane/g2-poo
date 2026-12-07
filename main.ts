// murilao ta trampando muito aq rpz falem cmg antes de mexer pls B)


import express, { type Request, type Response, type NextFunction } from "express"; //biblioteca que simplifica as rotas da API
//Request, Response e NextFunction são só os tipos do req, do res e do next (pra usar fora das rotas)

import crypto from "node:crypto"; //pra gerar o token aleatório da sessão

import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"; //pra gravar as fotos na pasta uploads

import { conversa, mensagem } from "./chat.ts"; //chat da Ellen
import { sqliteChatRepositorio } from "./chatRepositorio.ts";

import { VendedorService } from "./vendedorservice.ts"; //serviço do vendedor da Helo
import { relatorioClientes, type resumoCliente } from "./relatorio.ts"; //relatório de clientes da Ellen

import { carregar_mercado, comida, geral, usuario, produto, transacao, salvar_mercado_sqlite, sqliteBanco, horario, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio } from "./classes.ts" //chamando as classes do outro arquivo

const banco =  new sqliteBanco("unifood.db")

//cada repositorio recebe o banco pra pegar a própria tabela
const repo_usuarios = new sqliteUsuarioRepositorio(banco);
const repo_produtos = new sqliteProdutosRepositorio(banco);
const repo_transacoes = new sqliteTransacaoRepositorio(banco);

const mercado = carregar_mercado(repo_usuarios, repo_produtos, repo_transacoes);

//atalho pra gravar o mercado inteiro de volta no banco (chamar sempre que mudar alguma coisa)
const salvar = () => salvar_mercado_sqlite(mercado, banco, repo_usuarios, repo_produtos, repo_transacoes);

//serviço da Helo usando o NOSSO mercado. o segundo parâmetro é o "gancho" dela: roda depois de cada alteração
const servico_vendedor = new VendedorService(mercado, salvar);

//chat da Ellen: o repositório dela monta as conversas usando os usuários e produtos do NOSSO mercado
//(assim a API tem uma cópia só dos dados, em vez de o chat ter um mercado separado)
const repo_chat = new sqliteChatRepositorio(banco);
const conversas = repo_chat.carregar(mercado);

//grava as conversas e mensagens. o repositório apaga e regrava tudo, então faço dentro de uma transação (igual a Ellen faz)
function salvar_chat() {

    banco.db.exec("BEGIN TRANSACTION");

    try {
        repo_chat.salvar(conversas);
        banco.db.exec("COMMIT");
    } catch(e) {
        banco.db.exec("ROLLBACK");
        throw e;
    }
}

// horario(9, 5) -> "09:05" (padStart completa com zero à esquerda até ter 2 dígitos)
function hora_texto(h: horario): string {
    return String(h.horas).padStart(2, "0") + ":" + String(h.minutos).padStart(2, "0");
}

// "08:30" -> horario(8, 30). se o texto não for uma hora válida devolve undefined
function ler_hora(texto: unknown): horario | undefined {

    if(typeof texto !== "string" || !/^\d{2}:\d{2}$/.test(texto)) //tem que ser 2 dígitos, ":" e 2 dígitos
        return undefined;

    const [horas, minutos] = texto.split(":").map(Number); //"08:30" -> [8, 30]

    if(horas > 23 || minutos > 59)
        return undefined;

    return new horario(horas, minutos);
}

//o que pode ir pro frontend de um usuário logado (nada de senha_hash e salt)
function usuario_json(u: usuario) {
    return {
        id: u.id_user,
        nome: u.nome,
        email: u.email,
        telefone: u.numero_telefone,
        numeroDeCompras: u.numero_de_compras,
        numeroDeVendas: u.numero_de_vendas,
        curso: u.curso,
        campus: u.campus,
        fotoUrl: u.foto_url ?? null,
    };
}

//categoria do produto: na comida é o tipo (DOCE, SALGADO...), no produto geral é o campo categoria (LIVROS...)
function categoria_de(prod: produto): string {

    if(prod instanceof comida)
        return prod.tipo;

    if(prod instanceof geral)
        return prod.categoria;

    return "";
}

//o que pode ir pro frontend de um produto (do vendedor vai só id, nome e foto)
function produto_json(prod: produto) {
    return {
        id: prod.id_produto,
        nome: prod.nome,
        preco: prod.preco,
        quantidade: prod.quantidade,
        horaInicio: hora_texto(prod.horario_inicio),
        horaFim: hora_texto(prod.horario_final),
        tipo: prod instanceof comida ? prod.tipo : null, // só comida tem tipo; null = produto geral
        categoria: categoria_de(prod),
        descricao: prod.descricao, //a legenda do feed
        fotoUrl: prod.foto_url ?? null,
        criadoEm: data_texto(prod.criado_em),
        condicao: prod instanceof geral ? prod.condicao : null, //só produto geral
        feitoNoDia: prod instanceof comida ? prod.feito_no_dia : false, //só comida
        pausado: prod.pausado, //da Helo
        pontoVenda: prod.ponto_venda, //da Helo: onde retirar
        disponivelAgora: prod.esta_disponivel(horario_agora()), //tem estoque e está dentro do horário agora
        vendedor: { id: prod.vendedor.id_user, nome: prod.vendedor.nome, fotoUrl: prod.vendedor.foto_url ?? null },
    };
}

//sessões: token -> id do usuário
//fica só na memória, então se o servidor reiniciar todo mundo precisa logar de novo
const sessoes = new Map<string, string>();

//pega o token que veio no cookie "sessao"
function ler_token(req: Request): string | undefined {

    //o cookie chega como um texto só: "outro=1; sessao=abc123"
    for(const parte of (req.headers.cookie ?? "").split(";")) {

        const [nome, valor] = parte.trim().split("="); //"sessao=abc" -> ["sessao", "abc"]

        if(nome === "sessao")
            return valor;
    }

    return undefined;
}

//descobre quem está fazendo a requisição (ou undefined se não estiver logado)
function usuario_logado(req: Request): usuario | undefined {

    const token = ler_token(req);
    if(!token)
        return undefined;

    const id = sessoes.get(token);
    if(!id)
        return undefined;

    for(const user of mercado.usuarios) {

        if(user.id_user === id)
            return user;
    }

    return undefined;
}

//middleware: roda antes da rota e só deixa passar quem está logado
function exigir_login(req: Request, res: Response, next: NextFunction) {

    const eu = usuario_logado(req);

    if(!eu)
        return res.status(401).json({ erro: { codigo: "NAO_AUTENTICADO", mensagem: "Faça login para continuar." } });

    res.locals.usuario = eu; //guarda o usuário pra rota usar
    next(); //libera pra rota
}

//o que sai do corpo de uma requisição de produto depois de validado
interface dados_produto {
    nome: string;
    preco: number;
    quantidade: number;
    inicio: horario;
    fim: horario;
    tipo?: string; //só comida tem
    categoria: string; //só produto geral usa (comida usa o tipo)
    descricao: string; //legenda
    foto?: string | null; //data URL de uma foto nova, o endereço da foto que já tinha, ou null pra tirar a foto
    condicao: string; //NOVO ou USADO (só produto geral)
    feito_no_dia: boolean; //só comida
    ponto_venda?: string; //da Helo: onde retirar (undefined = não mexe)
}

//a foto chega do frontend como texto: "data:image/webp;base64,AAAA..." (o app já diminui a foto no celular)
const FOTO_DATA_URL = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/;
const TAMANHO_MAX_FOTO = 5 * 1024 * 1024; //5 MB

//grava a foto na pasta uploads e devolve o endereço dela (ex.: /uploads/abc.webp)
//o nome do arquivo é sempre um id aleatório: nunca uso um nome que veio de fora
function salvar_foto(data_url: string): string | undefined {

    const partes = FOTO_DATA_URL.exec(data_url);
    if(!partes)
        return undefined;

    const bytes = Buffer.from(partes[2], "base64"); //base64 -> bytes da imagem

    if(bytes.length > TAMANHO_MAX_FOTO)
        return undefined;

    if(!existsSync("uploads"))
        mkdirSync("uploads");

    const nome_arquivo = crypto.randomUUID() + "." + partes[1];
    writeFileSync("uploads/" + nome_arquivo, bytes);

    return "/uploads/" + nome_arquivo;
}

//apaga uma foto antiga da pasta uploads (só se for mesmo um arquivo nosso, nunca outro caminho)
function apagar_foto(url: string | undefined) {

    if(!url || !/^\/uploads\/[a-f0-9-]+\.(webp|jpeg|png)$/.test(url))
        return;

    rmSync("." + url, { force: true }); //force: se o arquivo não existir, não dá erro
}

//decide a foto de um produto ou perfil a partir do que veio na requisição
//devolve o endereço novo, ou o texto do erro dentro de { erro }
function ler_foto(foto: string | null | undefined, atual: string | undefined): string | undefined | { erro: string } {

    if(foto === undefined || foto === atual)
        return atual; //não veio nada ou veio a mesma: mantém

    if(foto === null || foto === "")
        return undefined; //pediu pra tirar a foto

    const nova = salvar_foto(foto);

    if(!nova)
        return { erro: "A foto precisa ser uma imagem JPG, PNG ou WEBP de até 5 MB." };

    return nova;
}

//confere o corpo de criar/editar produto
//devolve o texto do erro (se tiver algo errado) ou os dados já prontos pra usar
function ler_dados_produto(corpo: { [campo: string]: unknown } | undefined): string | dados_produto {

    const {
        nome,
        preco,
        quantidade,
        horaInicio,
        horaFim,
        tipo,
        categoria,
        descricao,
        foto,
        condicao,
        feitoNoDia,
        pontoVenda
    } = corpo ?? {};

    const inicio = ler_hora(horaInicio);
    const fim = ler_hora(horaFim);

    if(typeof nome !== "string" || nome.trim() === "")
        return "Informe o nome do produto.";

    if(typeof preco !== "number" || preco <= 0)
        return "O preço precisa ser um número maior que zero.";

    if(typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade < 0) //isInteger: número sem casa decimal
        return "A quantidade precisa ser um número inteiro (0 ou mais).";

    if(!inicio || !fim)
        return "Informe horaInicio e horaFim no formato HH:MM.";

    if(fim.em_minutos() <= inicio.em_minutos())
        return "A hora de fim precisa ser depois da hora de início.";

    //tipo é opcional: se vier, tem que ser um texto (ex.: Doce, Salgado)
    if(tipo !== undefined && tipo !== null && (typeof tipo !== "string" || tipo.trim() === ""))
        return "O tipo precisa ser um texto (ex.: Doce, Salgado).";

    if(categoria !== undefined && categoria !== null && typeof categoria !== "string")
        return "A categoria precisa ser um texto (ex.: LIVROS).";

    if(descricao !== undefined && descricao !== null && typeof descricao !== "string")
        return "A descrição precisa ser um texto.";

    if(typeof descricao === "string" && descricao.length > 1000)
        return "A descrição pode ter no máximo 1000 caracteres.";

    if(foto !== undefined && foto !== null && typeof foto !== "string")
        return "A foto precisa ser enviada como texto (data URL).";

    if(condicao !== undefined && condicao !== null && condicao !== "NOVO" && condicao !== "USADO")
        return "A condição precisa ser NOVO ou USADO.";

    if(feitoNoDia !== undefined && typeof feitoNoDia !== "boolean")
        return "feitoNoDia precisa ser true ou false.";

    if(pontoVenda !== undefined && (typeof pontoVenda !== "string" || pontoVenda.length > 100))
        return "O ponto de venda precisa ser um texto de até 100 caracteres.";

    return {
        nome: nome.trim(),
        preco: preco,
        quantidade: quantidade,
        inicio: inicio,
        fim: fim,
        tipo: typeof tipo === "string" ? tipo.trim() : undefined,
        categoria: typeof categoria === "string" ? categoria.trim() : "",
        descricao: typeof descricao === "string" ? descricao.trim() : "",
        foto: foto as string | null | undefined,
        condicao: condicao === "NOVO" ? "NOVO" : "USADO",
        feito_no_dia: feitoNoDia === true,
        ponto_venda: typeof pontoVenda === "string" ? (pontoVenda.trim() || "A combinar") : undefined,
    };
}

//acha um produto do mercado pelo id (ou undefined se não existir)
function achar_produto(id: string): produto | undefined {

    for(const prod of mercado.produtos) {

        if(prod.id_produto === id)
            return prod;
    }

    return undefined;
}

//status da reserva pro frontend, a partir do status que a Ellen colocou na transação (pendente, concluida ou cancelada)
//a pendente se divide em duas: PENDENTE (esperando o vendedor confirmar) e CONFIRMADA (vendedor confirmou, falta o comprador confirmar o recebimento)
function status_reserva(t: transacao): string {

    if(t.status === "concluida")
        return "CONCLUIDA";

    if(t.status === "cancelada")
        return "CANCELADA";

    if(t.confirmacao_vendedor)
        return "CONFIRMADA";

    return "PENDENTE";
}

//data em milissegundos -> texto no formato que o javascript do frontend entende (ou null se não tiver)
function data_texto(ms: number | undefined): string | null {

    if(ms === undefined)
        return null;

    return new Date(ms).toISOString();
}

//o que pode ir pro frontend de uma reserva (do cliente e do vendedor vai só id e nome)
function reserva_json(t: transacao) {
    return {
        id: t.id_transaction,
        idPedido: t.id_pedido, //reservas feitas juntas têm o mesmo pedido
        produto: produto_json(t.produto),
        quantidade: t.quantidade,
        precoUnitario: t.preco_unitario, //preço na hora da reserva (se o vendedor mudar depois, aqui não muda)
        total: t.preco_unitario * t.quantidade,
        status: status_reserva(t),
        confirmadaPeloVendedor: t.confirmacao_vendedor, //confirmação dupla do Eduardo
        confirmadaPeloCliente: t.confirmacao_comprador,
        criadaEm: data_texto(t.data_criacao),
        expiraEm: data_texto(t.expira_em),
        finalizadaEm: data_texto(t.data_finalizacao), //quando foi concluída ou cancelada
        horarioRetirada: data_texto(t.horario_retirada), //quando o cliente disse que vai buscar
        observacao: t.observacao ?? null,
        cliente: { id: t.comprador.id_user, nome: t.comprador.nome },
        vendedor: { id: t.vendedor.id_user, nome: t.vendedor.nome },
    };
}

//todas as reservas do mercado, da mais nova pra mais antiga
//o histórico de cada vendedor (da Ellen) guarda as pendentes, as concluídas e as canceladas
function todas_as_reservas(): transacao[] {

    const todas: transacao[] = [];

    for(const user of mercado.usuarios) {

        for(const t of user.historico_transacoes) {
            todas.push(t);
        }
    }

    todas.sort((a, b) => b.data_criacao - a.data_criacao); //mais nova primeiro

    return todas;
}

//acha uma reserva pelo id, mas só entre as reservas em que o usuário participa (como cliente ou como vendedor)
//assim ninguém consegue ver ou mexer na reserva dos outros
function achar_reserva(eu: usuario, id: string): transacao | undefined {

    for(const t of todas_as_reservas()) {

        if(t.id_transaction === id && (t.comprador === eu || t.vendedor === eu))
            return t;
    }

    return undefined;
}

//o horário de agora como objeto horario (pra comparar com o horário dos produtos)
function horario_agora(): horario {
    const d = new Date();
    return new horario(d.getHours(), d.getMinutes());
}

//acha um usuário do mercado pelo id (ou undefined se não existir)
function achar_usuario(id: string): usuario | undefined {

    for(const user of mercado.usuarios) {

        if(user.id_user === id)
            return user;
    }

    return undefined;
}

//o que os OUTROS podem ver de um vendedor (sem email e sem telefone)
function vendedor_json(u: usuario) {
    return {
        id: u.id_user,
        nome: u.nome,
        numeroDeVendas: u.numero_de_vendas,
        curso: u.curso,
        campus: u.campus,
        fotoUrl: u.foto_url ?? null,
    };
}

//lê um filtro da URL (ex.: /api/produtos?texto=bolo -> "bolo")
//se não veio, veio vazio ou veio repetido (?texto=a&texto=b vira lista), devolve undefined
function ler_query(valor: unknown): string | undefined {

    if(typeof valor === "string" && valor.trim() !== "")
        return valor.trim();

    return undefined;
}

//o que pode ir pro frontend de uma mensagem do chat
function mensagem_json(m: mensagem) {
    return {
        id: m.id_mensagem,
        autorId: m.autor.id_user,
        texto: m.texto,
        enviadaEm: data_texto(m.enviada_em),
        lida: m.lida,
    };
}

//resumo de uma conversa pra lista de conversas (com quem é, sobre qual produto, última mensagem e quantas não li)
function conversa_json(c: conversa, eu: usuario) {

    const outro = c.outro_participante(eu);
    const ultima = c.ultima_mensagem();

    return {
        id: c.id_conversa,
        outro: outro ? vendedor_json(outro) : null, //só o que é público (sem email e telefone)
        produto: c.produto ? produto_json(c.produto) : null, //null quando a conversa não é sobre um produto
        ultimaMensagem: ultima ? mensagem_json(ultima) : null,
        naoLidas: c.nao_lidas(eu),
    };
}

//acha uma conversa pelo id, mas só se o usuário participa dela
function achar_conversa(eu: usuario, id: string): conversa | undefined {

    const c = conversas.buscar_conversa(id);

    if(!c || !c.participa(eu))
        return undefined;

    return c;
}

const app = express();

app.use(express.json({ limit: "8mb" })); // faz o express transformar o corpo JSON da requisição (8mb por causa das fotos)
app.use("/uploads", express.static("uploads")); //as fotos ficam acessíveis em /uploads/nome.webp
// ele transforma no req.body pra ser usado dps nas minhas funções


//rotas : método + caminho

app.get("/api/saude", (req, res) => {

    res.json({ "ok": true }); // responde com JSON (200 é quando a comunicação é bem sucedida)
})

//rota padrão: o frontend puxa tudo que tá disponível agora por essa rota
app.get("/api/feed", (req, res) => {

    const d = new Date(); //to pegando o horário atual 

    const agora = new horario(d.getHours(), d.getMinutes());

    // não é mais produto[]: guardamos objetos simples, só com o que pode ir pro frontend
    const lista_disponiveis = [];

    //listo os produtos disponíveis agora que estão dentro do mercado
    for(const prod of mercado.produtos) {

        if(prod.esta_disponivel(agora)){
            //aqui eu to mandando só as info que o frontend precisa (ver produto_json lá em cima)
            lista_disponiveis.push(produto_json(prod));
        }
    }


    res.json(lista_disponiveis);

})

//rota de cadastro

app.post("/api/auth/cadastro", (req, res) => {

    const {
        nome,
        email,
        senha,
        telefone,
        curso,
        campus
    } = req.body ?? {}; //pegou os valores trazidos na requisição (o ?? {} evita quebrar se vier sem corpo)

    //confere se os campos obrigatórios vieram e são texto
    if(typeof nome !== "string" || typeof email !== "string" || typeof senha !== "string" || nome.trim() === "")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe nome, email e senha." } });

    //o cadastrar guarda o email em minúsculo e sem espaço, então comparo do mesmo jeito
    const email_normalizado = email.trim().toLowerCase();

    //só o email precisa ser único (dá pra ter dois usuários com o mesmo nome)
    for(const user of mercado.usuarios) {

        if(user.email === email_normalizado)
            return res.status(409).json({ erro: { codigo: "EMAIL_EM_USO", mensagem: "Já existe uma conta com esse email." } });
    }

    let novo_usuario: usuario;

    //o cadastrar valida email @unifesp.br e senha com 8+ caracteres, e lança erro se não passar
    try {
        novo_usuario = usuario.cadastrar(nome.trim(), email, typeof telefone === "string" ? telefone : "", senha);
    } catch(e) {
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: (e as Error).message } });
    }

    //curso e campus são opcionais (aparecem no perfil)
    novo_usuario.curso = typeof curso === "string" ? curso.trim() : "";
    novo_usuario.campus = typeof campus === "string" ? campus.trim() : "";

    mercado.usuarios.push(novo_usuario);
    salvar(); //grava no banco

    //201 = criado. mando só os dados seguros (nada de senha_hash e salt)
    res.status(201).json(usuario_json(novo_usuario));
})

//rota de login

app.post("/api/auth/entrar", (req, res) => {

    const {
        email,
        senha
    } = req.body ?? {};

    if(typeof email !== "string" || typeof senha !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe email e senha." } });

    const email_normalizado = email.trim().toLowerCase();

    let encontrado: usuario | undefined;

    for(const user of mercado.usuarios) {

        if(user.email === email_normalizado)
            encontrado = user;
    }

    //mesma mensagem pros dois casos, senão dá pra descobrir quais emails têm conta
    if(!encontrado || !encontrado.verificar_senha(senha))
        return res.status(401).json({ erro: { codigo: "CREDENCIAIS_INVALIDAS", mensagem: "Email ou senha incorretos." } });

    //cria a sessão: token aleatório -> id do usuário
    const token = crypto.randomBytes(32).toString("hex");
    sessoes.set(token, encontrado.id_user);

    //httpOnly: o javascript da página não consegue ler o cookie
    //maxAge: 7 dias em milissegundos
    res.cookie("sessao", token, { httpOnly: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json(usuario_json(encontrado));
})

//rota que diz quem está logado (o frontend chama quando abre o app pra saber se já tem sessão)

app.get("/api/eu", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //o exigir_login já achou o usuário e guardou aqui

    res.json(usuario_json(eu));
})

//rota de logout

app.post("/api/auth/sair", (req, res) => {

    const token = ler_token(req);

    //apaga a sessão do Map: mesmo que alguém tenha copiado o token, ele não vale mais
    if(token)
        sessoes.delete(token);

    res.clearCookie("sessao"); //pede pro navegador apagar o cookie

    res.status(204).end(); //204 = deu certo e não tem nada pra mandar de volta
})

//rota de criação de produto (só pra quem está logado: o exigir_login roda antes como middleware)

app.post("/api/minha-loja/produtos", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //quem está logado é o vendedor

    //as validações ficam no ler_dados_produto (a rota de editar usa as mesmas)
    const dados = ler_dados_produto(req.body);

    if(typeof dados === "string") //veio o texto do erro
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: dados } });

    const foto = ler_foto(dados.foto, undefined); //grava a foto na pasta uploads (se veio)

    if(typeof foto === "object") //veio { erro }
        return res.status(400).json({ erro: { codigo: "FOTO_INVALIDA", mensagem: foto.erro } });

    //quem cria é o cadastrarProduto do serviço da Helo: valida, chama o criar_produto do usuário
    //(com tipo vira comida, sem tipo vira produto geral), coloca o ponto de venda e guarda no mercado
    const resultado = servico_vendedor.cadastrarProduto(eu, {
        nome: dados.nome,
        preco: dados.preco,
        quantidade: dados.quantidade,
        horario_inicio: dados.inicio,
        horario_final: dados.fim,
        ponto_venda: dados.ponto_venda,
        tipo: dados.tipo,
    });

    if(!resultado.sucesso || !resultado.dados) {
        apagar_foto(foto); //o produto não foi criado, então a foto não serve
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: resultado.mensagem } });
    }

    const novo_produto = resultado.dados;

    //os campos que o serviço da Helo não conhece (legenda, foto, categoria...) ficam aqui na rota
    novo_produto.descricao = dados.descricao;
    novo_produto.foto_url = foto;

    if(novo_produto instanceof geral) {
        novo_produto.categoria = dados.categoria;
        novo_produto.condicao = dados.condicao;
    }

    if(novo_produto instanceof comida)
        novo_produto.feito_no_dia = dados.feito_no_dia;

    salvar(); //grava de novo no banco, agora com os campos acima

    res.status(201).json(produto_json(novo_produto));
})

//rota para buscar os próprios produtos (usada pelo frontend para preencher seu perfil)
//é só dar um get onde já fazemos o post para criar o produto
app.get("/api/minha-loja/produtos", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //o exigir_login já achou quem está logado

    //o listarMeusProdutos do serviço da Helo pega só os produtos em que o vendedor é quem está logado
    const meus_produtos = servico_vendedor.listarMeusProdutos(eu).map(produto_json);

    //diferente do feed, aqui vem tudo (até sem estoque ou fora do horário), já que é o dono vendo a própria loja
    res.json(meus_produtos);
})

//rota pra ver um produto específico (a tela de detalhe do produto)
//é pública igual o feed: dá pra ver o produto sem estar logado

app.get("/api/produtos/:id", (req,res) => {

    const id = req.params.id; //o :id do caminho chega em req.params (ex.: /api/produtos/abc -> "abc")

    for(const prod of mercado.produtos) {

        if(prod.id_produto === id){

            return res.json(produto_json(prod)); //return: achou, responde e para (senão continua o for)
        }

    }

    //se chegou aqui o for terminou sem achar nenhum produto com esse id
    res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });
})



//rota de edição de produto (só o dono pode editar)

app.put("/api/minha-loja/produtos/:id", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const prod = achar_produto(String(req.params.id)); //String(): pro TypeScript, o params pode ser texto ou lista de textos

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    //403 = você está logado, mas não tem permissão pra mexer nisso
    if(prod.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Esse produto não é seu." } });

    const dados = ler_dados_produto(req.body);

    if(typeof dados === "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: dados } });

    //comida e geral são classes diferentes: não dá pra um objeto trocar de classe
    //então só deixo editar o tipo de uma comida (ex.: Doce -> Salgado), não transformar comida em geral ou o contrário
    if((prod instanceof comida) !== (dados.tipo !== undefined))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: prod instanceof comida ? "Comida precisa ter um tipo (ex.: Doce, Salgado)." : "Esse produto não é comida, então não tem tipo." } });

    //foto: se veio uma nova, grava (a antiga só é apagada lá embaixo, depois que a edição deu certo)
    const foto = ler_foto(dados.foto, prod.foto_url);

    if(typeof foto === "object")
        return res.status(400).json({ erro: { codigo: "FOTO_INVALIDA", mensagem: foto.erro } });

    //o editarProduto do serviço da Helo edita o próprio objeto (assim as reservas que apontam pra ele continuam valendo)
    //ele cuida de nome, preço, estoque, horário, ponto de venda e tipo da comida
    const resultado = servico_vendedor.editarProduto(eu, prod, {
        nome: dados.nome,
        preco: dados.preco,
        quantidade: dados.quantidade,
        horario_inicio: dados.inicio,
        horario_final: dados.fim,
        ponto_venda: dados.ponto_venda,
        tipo: dados.tipo,
    });

    if(!resultado.sucesso) {
        if(foto !== prod.foto_url)
            apagar_foto(foto); //a edição foi recusada, então a foto nova não serve
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: resultado.mensagem } });
    }

    //os campos que o serviço da Helo não conhece ficam aqui na rota
    prod.descricao = dados.descricao;

    if(prod instanceof geral) {
        prod.categoria = dados.categoria;
        prod.condicao = dados.condicao;
    }

    if(prod instanceof comida)
        prod.feito_no_dia = dados.feito_no_dia;

    if(foto !== prod.foto_url) {
        apagar_foto(prod.foto_url);
        prod.foto_url = foto;
    }

    salvar();

    res.json(produto_json(prod));
})

//rotas pra pausar e reativar um anúncio (só o dono)
//quem faz a troca é o alternarPausa do serviço da Helo, que já tem a regra: não reativa anúncio com estoque zerado

app.post("/api/minha-loja/produtos/:id/pausar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const prod = achar_produto(String(req.params.id));

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Esse produto não é seu." } });

    if(prod.pausado)
        return res.status(409).json({ erro: { codigo: "JA_PAUSADO", mensagem: "Esse anúncio já está pausado." } });

    const resultado = servico_vendedor.alternarPausa(eu, prod); //o serviço da Helo já salva no banco (gancho)

    if(!resultado.sucesso)
        return res.status(409).json({ erro: { codigo: "PAUSA_RECUSADA", mensagem: resultado.mensagem } });

    res.json(produto_json(prod));
})

app.post("/api/minha-loja/produtos/:id/reativar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const prod = achar_produto(String(req.params.id));

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Esse produto não é seu." } });

    if(!prod.pausado)
        return res.status(409).json({ erro: { codigo: "NAO_PAUSADO", mensagem: "Esse anúncio já está ativo." } });

    const resultado = servico_vendedor.alternarPausa(eu, prod);

    if(!resultado.sucesso) //ex.: estoque zerado (regra da Helo)
        return res.status(409).json({ erro: { codigo: "REATIVACAO_RECUSADA", mensagem: resultado.mensagem } });

    res.json(produto_json(prod));
})

//rota de remoção de produto (só o dono pode remover)

app.delete("/api/minha-loja/produtos/:id", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const prod = achar_produto(String(req.params.id));

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Esse produto não é seu." } });

    //se esse produto já apareceu em alguma reserva, apagar deixaria a reserva apontando pra um produto que não existe
    //(e o banco nem deixaria salvar, porque a tabela transacoes aponta pra tabela produtos)
    //agora o histórico guarda as concluídas e canceladas também, então elas contam
    for(const t of eu.historico_transacoes) {

        if(t.produto !== prod)
            continue;

        if(t.status === "pendente")
            return res.status(409).json({ erro: { codigo: "TEM_RESERVAS", mensagem: "Esse produto tem reservas em andamento. Resolva as reservas antes de remover." } });

        return res.status(409).json({ erro: { codigo: "TEM_HISTORICO", mensagem: "Esse produto já tem vendas no histórico e não pode ser apagado. Zere o estoque pra ele sair do feed." } });
    }

    //o removerProduto do serviço da Helo tira o produto da lista do mercado e salva no banco (gancho)
    //(ele também recusa produto com reserva ativa, mas isso já foi barrado acima com um código mais específico)
    const resultado = servico_vendedor.removerProduto(eu, prod);

    if(!resultado.sucesso)
        return res.status(409).json({ erro: { codigo: "REMOCAO_RECUSADA", mensagem: resultado.mensagem } });

    apagar_foto(prod.foto_url); //a foto não serve mais pra nada

    res.status(204).end(); //204 = deu certo e não tem nada pra mandar de volta
})

//rota pra somar ou tirar do estoque sem precisar editar o produto todo (só o dono)
//ex.: { "delta": 10 } fez mais 10 brigadeiros; { "delta": -3 } vendeu 3 por fora do app

app.post("/api/minha-loja/produtos/:id/estoque", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const prod = achar_produto(String(req.params.id));

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Esse produto não é seu." } });

    const { delta } = req.body ?? {};

    if(typeof delta !== "number" || !Number.isInteger(delta) || delta === 0)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe delta: um número inteiro diferente de zero (positivo soma, negativo tira)." } });

    //o estoque não pode ficar negativo
    if(prod.quantidade + delta < 0)
        return res.status(400).json({ erro: { codigo: "ESTOQUE_INSUFICIENTE", mensagem: `Só tem ${prod.quantidade} em estoque, não dá pra tirar ${-delta}.` } });

    //o atualizarEstoque do serviço da Helo recebe o estoque novo (não o delta) e salva no banco (gancho)
    const resultado = servico_vendedor.atualizarEstoque(eu, prod, prod.quantidade + delta);

    if(!resultado.sucesso)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: resultado.mensagem } });

    res.json(produto_json(prod));
})


//a partir daqui tá só cuidando das reservas :) 

//rota de reserva: o cliente logado reserva uma quantidade de um produto

app.post("/api/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //quem está reservando é o cliente

    const {
        produtoId,
        quantidade,
        horario, //quando o cliente vai buscar, ex.: "2026-12-07T12:30:00.000Z" (opcional)
        observacao //recado pro vendedor (opcional)
    } = req.body ?? {};

    //Date.parse transforma o texto da data em milissegundos (ou NaN se não for uma data)
    const horario_retirada = typeof horario === "string" ? Date.parse(horario) : undefined;

    if(horario !== undefined && (horario_retirada === undefined || Number.isNaN(horario_retirada)))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O horário de retirada não é uma data válida." } });

    if(observacao !== undefined && (typeof observacao !== "string" || observacao.length > 300))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A observação precisa ser um texto de até 300 caracteres." } });

    if(typeof produtoId !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe o produtoId." } });

    if(typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade <= 0)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A quantidade precisa ser um número inteiro maior que zero." } });

    const prod = achar_produto(produtoId);

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor === eu)
        return res.status(400).json({ erro: { codigo: "PRODUTO_PROPRIO", mensagem: "Você não pode reservar o seu próprio produto." } });

    if(prod.pausado)
        return res.status(409).json({ erro: { codigo: "PRODUTO_PAUSADO", mensagem: "Esse anúncio está pausado pelo vendedor." } });

    if(prod.quantidade < quantidade)
        return res.status(409).json({ erro: { codigo: "ESTOQUE_INSUFICIENTE", mensagem: `Só tem ${prod.quantidade} disponível.` } });

    //o reserva do usuário cria a transação, tira do estoque e coloca nas listas do cliente e do vendedor
    const nova = eu.reserva(prod, quantidade);

    if(!nova) //não deveria acontecer depois das validações acima, mas o reserva pode recusar
        return res.status(409).json({ erro: { codigo: "RESERVA_RECUSADA", mensagem: "Não foi possível reservar esse produto." } });

    nova.horario_retirada = horario_retirada;
    nova.observacao = typeof observacao === "string" && observacao.trim() !== "" ? observacao.trim() : undefined;

    salvar();

    res.status(201).json(reserva_json(nova));
})

//rota das minhas reservas como cliente (o que eu reservei)

app.get("/api/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const minhas_reservas = [];

    //com o histórico, aparecem também as concluídas e canceladas (o frontend separa pelo status)
    for(const t of todas_as_reservas()) {

        if(t.comprador === eu)
            minhas_reservas.push(reserva_json(t));
    }

    res.json(minhas_reservas);
})

//rota das reservas que eu recebi como vendedor (o que reservaram de mim)

app.get("/api/minha-loja/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const reservas_recebidas = [];

    for(const t of todas_as_reservas()) {

        if(t.vendedor === eu)
            reservas_recebidas.push(reserva_json(t));
    }

    res.json(reservas_recebidas);
})

//confirmação dupla do Eduardo: a venda só é concluída quando o VENDEDOR e o COMPRADOR confirmam
//- vendedor: POST /confirmar  -> confirmar_venda   (aceita a reserva: PENDENTE -> CONFIRMADA)
//- comprador: POST /confirmar-recebimento -> confirmar_compra (recebeu e pagou no encontro)
//quando as duas confirmações existem, o finalizando_compra (do Eduardo) conclui a venda: tira das listas
//de pendentes, marca como concluida e conta a compra e a venda. a ordem não importa

//rota pro vendedor confirmar (aceitar) a reserva

app.post("/api/reservas/:id/confirmar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id));

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    if(t.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Só o vendedor pode confirmar a reserva." } });

    if(t.status !== "pendente")
        return res.status(409).json({ erro: { codigo: "RESERVA_FINALIZADA", mensagem: "Essa reserva já foi concluída ou cancelada." } });

    if(t.confirmacao_vendedor)
        return res.status(409).json({ erro: { codigo: "JA_CONFIRMADA", mensagem: "Essa reserva já foi confirmada." } });

    //confirmar_venda do Eduardo: marca a confirmação do vendedor e, se o comprador já confirmou, conclui a venda
    eu.confirmar_venda(t);
    salvar();

    res.json(reserva_json(t));
})

//rota pro comprador confirmar que recebeu o produto e pagou no encontro
//só o próprio comprador confirma: ninguém confirma no lugar dele

app.post("/api/reservas/:id/confirmar-recebimento", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id));

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    if(t.comprador !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Só quem fez a reserva pode confirmar o recebimento." } });

    if(t.status !== "pendente")
        return res.status(409).json({ erro: { codigo: "RESERVA_FINALIZADA", mensagem: "Essa reserva já foi concluída ou cancelada." } });

    if(t.confirmacao_comprador)
        return res.status(409).json({ erro: { codigo: "JA_CONFIRMADA", mensagem: "Você já confirmou o recebimento." } });

    //confirmar_compra do Eduardo: marca a confirmação do comprador e, se o vendedor já confirmou, conclui a venda
    eu.confirmar_compra(t);
    salvar();

    res.json(reserva_json(t)); //se concluiu, a transação continua no histórico com status concluida
})

//rota pra cancelar a reserva. o estoque volta pro produto
//o cliente pode desistir e o vendedor pode cancelar à força enquanto a reserva está em andamento
//(depois de concluída ou cancelada dá 409, e depois que o comprador confirmou o recebimento também)
//decisão do grupo: o cliente pode cancelar mesmo depois de confirmada, porque o aluno pode ter um imprevisto e sair da faculdade

app.post("/api/reservas/:id/cancelar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id)); //o achar_reserva já garante que eu sou o cliente ou o vendedor

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    if(t.status !== "pendente")
        return res.status(409).json({ erro: { codigo: "RESERVA_FINALIZADA", mensagem: "Essa reserva já foi concluída ou cancelada." } });

    //o comprador já disse que recebeu: cancelar agora devolveria ao estoque um produto que já foi entregue
    if(t.confirmacao_comprador)
        return res.status(409).json({ erro: { codigo: "JA_RECEBIDA", mensagem: "O comprador já confirmou o recebimento dessa reserva." } });

    //cancelar_reserva: tira das listas, para o timer de expiração, devolve a quantidade pro estoque e marca como cancelada
    if(t.vendedor === eu) {
        //o vendedor cancela pelo recusarOuCancelarReserva do serviço da Helo (que salva no banco pelo gancho)
        const resultado = servico_vendedor.recusarOuCancelarReserva(eu, t);

        if(!resultado.sucesso)
            return res.status(409).json({ erro: { codigo: "CANCELAMENTO_RECUSADO", mensagem: resultado.mensagem } });
    }
    else {
        eu.cancelar_reserva(t); //o serviço da Helo é só do vendedor: o cliente desiste direto pela classe
        salvar();
    }

    res.json(reserva_json(t));
})

//rota pra ver uma reserva específica (tela de detalhe da reserva)
//só quem participa (cliente ou vendedor) consegue ver

app.get("/api/reservas/:id", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id)); //o achar_reserva só procura nas reservas em que eu participo

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    res.json(reserva_json(t));
})

//rota da página pública de um vendedor

app.get("/api/vendedores/:id", (req, res) => {

    const vendedor = achar_usuario(String(req.params.id));

    if(!vendedor)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Vendedor não encontrado." } });

    res.json(vendedor_json(vendedor));
})

//rota dos produtos de um vendedor (pra página pública dele)
//vem tudo, cada um com disponivelAgora pra tela mostrar o que dá pra comprar agora

app.get("/api/vendedores/:id/produtos", (req, res) => {

    const vendedor = achar_usuario(String(req.params.id));

    if(!vendedor)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Vendedor não encontrado." } });

    const produtos_do_vendedor = [];

    for(const prod of mercado.produtos) {

        if(prod.vendedor === vendedor && !prod.pausado) //pausado não aparece pros outros
            produtos_do_vendedor.push(produto_json(prod));
    }

    res.json(produtos_do_vendedor);
})

//rota pra editar o próprio perfil
//PATCH (e não PUT) porque só muda o que veio: dá pra mandar só o nome, só o telefone ou os dois

app.patch("/api/eu", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const {
        nome,
        telefone,
        curso,
        campus,
        foto
    } = req.body ?? {};

    //undefined = não veio, então não mexe nesse campo
    if(nome !== undefined && (typeof nome !== "string" || nome.trim() === ""))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O nome não pode ficar vazio." } });

    if(telefone !== undefined && typeof telefone !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O telefone precisa ser um texto." } });

    if((curso !== undefined && typeof curso !== "string") || (campus !== undefined && typeof campus !== "string"))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Curso e campus precisam ser textos." } });

    if(foto !== undefined && foto !== null && typeof foto !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A foto precisa ser enviada como texto (data URL)." } });

    const nova_foto = ler_foto(foto, eu.foto_url);

    if(typeof nova_foto === "object")
        return res.status(400).json({ erro: { codigo: "FOTO_INVALIDA", mensagem: nova_foto.erro } });

    if(nova_foto !== eu.foto_url) {
        apagar_foto(eu.foto_url);
        eu.foto_url = nova_foto;
    }

    if(curso !== undefined)
        eu.curso = curso.trim();

    if(campus !== undefined)
        eu.campus = campus.trim();

    if(nome !== undefined)
        eu.nome = nome.trim();

    if(telefone !== undefined)
        eu.numero_telefone = telefone.trim();

    salvar();

    res.json(usuario_json(eu));
})

//rota do painel do vendedor: números da própria loja

app.get("/api/minha-loja/resumo", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const agora = horario_agora();

    //os números principais vêm do obterResumoDashboard do serviço da Helo
    const resumo = servico_vendedor.obterResumoDashboard(eu);

    if(!resumo.sucesso || !resumo.dados)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: resumo.mensagem } });

    //os que o serviço dela não calcula ficam aqui na rota
    let produtos_esgotados = 0; //estoque 0 e não pausado
    let disponiveis_agora = 0; //com estoque e dentro do horário

    for(const prod of servico_vendedor.listarMeusProdutos(eu)) {

        if(!prod.pausado && prod.quantidade <= 0)
            produtos_esgotados++;

        if(prod.esta_disponivel(agora))
            disponiveis_agora++;
    }

    let vendidas_hoje = 0; //quantas unidades foram pagas hoje
    let faturamento_hoje = 0;

    const hoje = new Date().toDateString(); //"Sat Dec 05 2026": serve pra comparar só o dia, sem a hora

    for(const t of eu.historico_transacoes) {

        //vendas concluídas hoje (pelo histórico da Ellen, que guarda quando foi finalizada e o preço da época)
        if(t.status === "concluida" && t.data_finalizacao !== undefined && new Date(t.data_finalizacao).toDateString() === hoje) {
            vendidas_hoje += t.quantidade;
            faturamento_hoje += t.preco_unitario * t.quantidade;
        }
    }

    res.json({
        totalProdutos: resumo.dados.totalProdutos,
        produtosAtivos: resumo.dados.produtosAtivos,
        produtosPausados: resumo.dados.produtosPausados,
        produtosEsgotados: produtos_esgotados,
        produtosDisponiveisAgora: disponiveis_agora,
        reservasPendentes: resumo.dados.reservasPendentes,
        reservasConfirmadas: resumo.dados.reservasAceitas,
        vendidasHoje: vendidas_hoje,
        faturamentoHoje: faturamento_hoje,
        vendasTotais: resumo.dados.vendasConcluidas,
    });
})

//rota do relatório de clientes do vendedor (quem compra, quanto, quando e o quê)
//quem calcula tudo é a classe relatorioClientes da Ellen, a partir do histórico de vendas
//a rota só transforma o resultado em JSON (do cliente vai só id e nome, nunca email ou telefone)

app.get("/api/minha-loja/relatorio", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const rel = new relatorioClientes(eu);

    //pedidos diferentes (uma compra com vários produtos é 1 pedido só, igual a Ellen conta)
    const pedidos = (c: resumoCliente) => new Set(c.compras.map((t) => t.id_pedido)).size;

    const cliente_json = (c: resumoCliente) => {
        const id = c.cliente.id_user;
        return {
            id: id,
            nome: c.cliente.nome,
            fotoUrl: c.cliente.foto_url ?? null,
            pedidos: pedidos(c),
            valorTotal: c.valorTotal,
            ultimaCompra: data_texto(c.ultimaCompra),
            ticketMedio: rel.ticketMedio(id),
            score: rel.scoreCliente(id),
            produtosPreferidos: rel.produtosPreferidos(id),
        };
    };

    res.json({
        clientes: rel.topClientes().map(cliente_json), //do que mais gastou pro que menos gastou
        clientesFieis: rel.clientesFieis().map((c) => c.cliente.id_user), //3 pedidos ou mais
        clientesInativos: rel.clientesInativos().map((c) => c.cliente.id_user), //30 dias sem comprar
        horariosCompra: rel.horariosCompra(),
        taxaCancelamento: rel.taxaCancelamento(), //em %
        produtosVendidosJuntos: rel.produtosVendidosJuntos(),
    });
})

//rota de busca com filtros (todos opcionais), ex.:
// /api/produtos?texto=brigadeiro&tipo=ALIMENTO&categorias=doce,salgado&precoMin=2&precoMax=10&disponivelAgora=true&ordenarPor=MENOR_PRECO
//tipo: ALIMENTO (comida) ou ITEM (produto geral), igual no frontend
//ordenarPor: RELEVANCIA (padrão), MENOR_PRECO, MAIOR_PRECO ou RECENTES

app.get("/api/produtos", (req, res) => {

    //tudo que vem na URL chega como texto em req.query
    const texto = ler_query(req.query.texto);
    const tipo = ler_query(req.query.tipo);
    const categorias = ler_query(req.query.categorias);
    const preco_min_texto = ler_query(req.query.precoMin);
    const preco_max_texto = ler_query(req.query.precoMax);
    const vendedor_id = ler_query(req.query.vendedorId);
    const so_disponiveis = ler_query(req.query.disponivelAgora) === "true";
    const ordenar_por = ler_query(req.query.ordenarPor) ?? "RELEVANCIA";

    if(tipo !== undefined && tipo !== "ALIMENTO" && tipo !== "ITEM")
        return res.status(400).json({ erro: { codigo: "FILTRO_INVALIDO", mensagem: "tipo precisa ser ALIMENTO ou ITEM." } });

    //preço vem como texto ("2.5"): Number converte, e se não for número vira NaN
    const preco_min = preco_min_texto === undefined ? undefined : Number(preco_min_texto);
    const preco_max = preco_max_texto === undefined ? undefined : Number(preco_max_texto);

    if((preco_min !== undefined && Number.isNaN(preco_min)) || (preco_max !== undefined && Number.isNaN(preco_max)))
        return res.status(400).json({ erro: { codigo: "FILTRO_INVALIDO", mensagem: "precoMin e precoMax precisam ser números." } });

    if(ordenar_por !== "RELEVANCIA" && ordenar_por !== "MENOR_PRECO" && ordenar_por !== "MAIOR_PRECO" && ordenar_por !== "RECENTES")
        return res.status(400).json({ erro: { codigo: "FILTRO_INVALIDO", mensagem: "ordenarPor precisa ser RELEVANCIA, MENOR_PRECO, MAIOR_PRECO ou RECENTES." } });

    //"Doce, salgado" -> ["doce", "salgado"] (em minúsculo pra comparar sem ligar pra maiúscula)
    const lista_categorias: string[] = [];

    if(categorias) {
        for(const c of categorias.split(",")) {
            if(c.trim() !== "")
                lista_categorias.push(c.trim().toLowerCase());
        }
    }

    const busca = texto ? texto.toLowerCase() : undefined;
    const agora = horario_agora();
    const encontrados: produto[] = [];

    //cada if testa um filtro: se o produto não passa, o continue pula pro próximo
    for(const prod of mercado.produtos) {

        //texto: procura no nome e no tipo da comida (assim "doce" acha o brigadeiro)
        if(busca && !prod.nome.toLowerCase().includes(busca) && !(prod instanceof comida && prod.tipo.toLowerCase().includes(busca)))
            continue;

        if(tipo === "ALIMENTO" && !(prod instanceof comida))
            continue;

        if(tipo === "ITEM" && prod instanceof comida)
            continue;

        //categorias: na comida compara com o tipo (DOCE...), no produto geral com a categoria (LIVROS...)
        if(lista_categorias.length > 0 && !lista_categorias.includes(categoria_de(prod).toLowerCase()))
            continue;

        if(preco_min !== undefined && prod.preco < preco_min)
            continue;

        if(preco_max !== undefined && prod.preco > preco_max)
            continue;

        if(prod.pausado) //anúncio pausado não aparece na busca (o dono vê em /minha-loja/produtos)
            continue;

        if(vendedor_id && prod.vendedor.id_user !== vendedor_id)
            continue;

        if(so_disponiveis && !prod.esta_disponivel(agora))
            continue;

        encontrados.push(prod); //passou em todos os filtros
    }

    //sort recebe uma função que compara dois produtos: negativo = a vem antes, positivo = b vem antes
    if(ordenar_por === "MENOR_PRECO")
        encontrados.sort((a, b) => a.preco - b.preco);
    else if(ordenar_por === "MAIOR_PRECO")
        encontrados.sort((a, b) => b.preco - a.preco);
    else if(ordenar_por === "RECENTES")
        encontrados.sort((a, b) => b.criado_em - a.criado_em); //mais novos primeiro

    const resultado = [];

    for(const prod of encontrados) {
        resultado.push(produto_json(prod));
    }

    res.json(resultado);
})

//rota das minhas conversas (da mais recente pra mais antiga)

app.get("/api/conversas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const minhas_conversas = [];

    for(const c of conversas.conversas_do_usuario(eu)) {
        minhas_conversas.push(conversa_json(c, eu));
    }

    res.json(minhas_conversas);
})

//rota do número de mensagens não lidas (pra bolinha vermelha no ícone do chat)

app.get("/api/conversas/nao-lidas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    res.json({ total: conversas.total_nao_lidas(eu) });
})

//rota pra abrir uma conversa com outro usuário (ou reaproveitar a que já existe)
//{ "produtoId": "..." } -> conversa com o vendedor sobre o produto
//{ "outroId": "..." } -> conversa com um usuário, sem produto

app.post("/api/conversas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const {
        outroId,
        produtoId
    } = req.body ?? {};

    let c: conversa;

    //as regras (não conversar consigo mesmo, conversa de produto ter o vendedor) ficam nas classes da Ellen, que lançam erro
    try {

        if(typeof produtoId === "string") {

            const prod = achar_produto(produtoId);

            if(!prod)
                return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

            c = conversas.conversar_com_vendedor(eu, prod);

        } else if(typeof outroId === "string") {

            const outro = achar_usuario(outroId);

            if(!outro)
                return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Usuário não encontrado." } });

            c = conversas.abrir_conversa(eu, outro);

        } else {
            return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe produtoId ou outroId." } });
        }

    } catch(e) {
        return res.status(400).json({ erro: { codigo: "CONVERSA_INVALIDA", mensagem: (e as Error).message } });
    }

    salvar_chat();

    res.status(201).json(conversa_json(c, eu));
})

//rota pra abrir uma conversa e ler as mensagens (ler marca como lidas as mensagens do outro)

app.get("/api/conversas/:id", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const c = achar_conversa(eu, String(req.params.id));

    if(!c)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Conversa não encontrada." } });

    const lista_mensagens = [];

    for(const m of c.ler(eu)) { //o ler da Ellen já marca como lidas
        lista_mensagens.push(mensagem_json(m));
    }

    salvar_chat(); //grava que as mensagens foram lidas

    res.json({
        ...conversa_json(c, eu), //... copia todos os campos do resumo
        mensagens: lista_mensagens,
    });
})

//rota pra enviar mensagem

app.post("/api/conversas/:id/mensagens", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const c = achar_conversa(eu, String(req.params.id));

    if(!c)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Conversa não encontrada." } });

    const { texto } = req.body ?? {};

    if(typeof texto !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe o texto da mensagem." } });

    let nova: mensagem;

    //a classe conversa confere se a mensagem não está vazia nem grande demais
    try {
        nova = c.enviar(eu, texto);
    } catch(e) {
        return res.status(400).json({ erro: { codigo: "MENSAGEM_INVALIDA", mensagem: (e as Error).message } });
    }

    salvar_chat();

    res.status(201).json(mensagem_json(nova));
})

//rota pra marcar a conversa como lida sem precisar baixar as mensagens de novo

app.post("/api/conversas/:id/lidas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const c = achar_conversa(eu, String(req.params.id));

    if(!c)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Conversa não encontrada." } });

    c.marcar_como_lidas(eu);
    salvar_chat();

    res.status(204).end();
})

//estes dois ficam DEPOIS de todas as rotas: o express só chega neles se nenhuma rota respondeu

//rota que não existe: responde em JSON em vez da página HTML padrão do express
app.use((req, res) => {
    res.status(404).json({ erro: { codigo: "ROTA_INEXISTENTE", mensagem: "Rota não encontrada." } });
})

//erro inesperado (ou JSON mal escrito no corpo): o express chama a função que tem 4 parâmetros
app.use((e: unknown, req: Request, res: Response, next: NextFunction) => {

    //o express.json() avisa assim quando o corpo não é um JSON válido
    if((e as { type?: string }).type === "entity.parse.failed")
        return res.status(400).json({ erro: { codigo: "JSON_INVALIDO", mensagem: "O corpo da requisição não é um JSON válido." } });

    console.error(e); //mostra no terminal pra gente conseguir achar o problema
    res.status(500).json({ erro: { codigo: "ERRO_INTERNO", mensagem: "Erro interno no servidor." } });
})

//porta e endereço: no computador de vocês continua 3000 em todas as interfaces (o celular na mesma rede acessa)
//no servidor o systemd passa UNIFOOD_PORTA e UNIFOOD_HOST=127.0.0.1, e só o Caddy fala com a API
const PORTA = Number(process.env.UNIFOOD_PORTA ?? 3000);
const HOST = process.env.UNIFOOD_HOST ?? "0.0.0.0";
app.listen(PORTA, HOST, () => console.log(`api está rodando em ${HOST}:${PORTA}`));

