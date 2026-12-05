// murilao ta trampando muito aq rpz falem cmg antes de mexer pls B)


import express, { type Request, type Response, type NextFunction } from "express"; //biblioteca que simplifica as rotas da API
//Request, Response e NextFunction são só os tipos do req, do res e do next (pra usar fora das rotas)

import crypto from "node:crypto"; //pra gerar o token aleatório da sessão

import { carregar_mercado, comida, usuario, produto, transacao, salvar_mercado_sqlite, sqliteBanco, horario, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio } from "./classes.ts" //chamando as classes do outro arquivo

const banco =  new sqliteBanco("unifood.db")

//cada repositorio recebe o banco pra pegar a própria tabela
const repo_usuarios = new sqliteUsuarioRepositorio(banco);
const repo_produtos = new sqliteProdutosRepositorio(banco);
const repo_transacoes = new sqliteTransacaoRepositorio(banco);

const mercado = carregar_mercado(repo_usuarios, repo_produtos, repo_transacoes);

//atalho pra gravar o mercado inteiro de volta no banco (chamar sempre que mudar alguma coisa)
const salvar = () => salvar_mercado_sqlite(mercado, banco, repo_usuarios, repo_produtos, repo_transacoes);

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
    };
}

//o que pode ir pro frontend de um produto (do vendedor vai só id e nome)
function produto_json(prod: produto) {
    return {
        id: prod.id_produto,
        nome: prod.nome,
        preco: prod.preco,
        quantidade: prod.quantidade,
        horaInicio: hora_texto(prod.horario_inicio),
        horaFim: hora_texto(prod.horario_final),
        tipo: prod instanceof comida ? prod.tipo : null, // só comida tem tipo; null = produto geral
        disponivelAgora: prod.esta_disponivel(horario_agora()), //tem estoque e está dentro do horário agora
        vendedor: { id: prod.vendedor.id_user, nome: prod.vendedor.nome },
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
        tipo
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

    return {
        nome: nome.trim(),
        preco: preco,
        quantidade: quantidade,
        inicio: inicio,
        fim: fim,
        tipo: typeof tipo === "string" ? tipo.trim() : undefined,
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

//status da reserva calculado a partir das duas confirmações da transação
//(o classes.ts não guarda status: quando os dois confirmam, a transação é finalizada e sai das listas)
function status_reserva(t: transacao): string {

    if(t.confirmacao_vendedor && t.confirmacao_comprador)
        return "CONCLUIDA";

    if(t.confirmacao_vendedor)
        return "CONFIRMADA"; //vendedor aceitou, falta o cliente retirar

    return "PENDENTE"; //esperando o vendedor aceitar
}

//o que pode ir pro frontend de uma reserva (do cliente e do vendedor vai só id e nome)
function reserva_json(t: transacao, status: string = status_reserva(t)) {
    return {
        id: t.id_transaction,
        produto: produto_json(t.produto),
        quantidade: t.quantidade,
        precoUnitario: t.produto.preco,
        total: t.produto.preco * t.quantidade,
        status: status,
        expiraEm: new Date(t.expira_em).toISOString(), //data no formato que o javascript do frontend entende
        cliente: { id: t.comprador.id_user, nome: t.comprador.nome },
        vendedor: { id: t.vendedor.id_user, nome: t.vendedor.nome },
    };
}

//acha uma reserva pelo id, mas só entre as reservas em que o usuário participa (como cliente ou como vendedor)
//assim ninguém consegue ver ou mexer na reserva dos outros
function achar_reserva(eu: usuario, id: string): transacao | undefined {

    for(const t of eu.transacoes_cliente) {

        if(t.id_transaction === id)
            return t;
    }

    for(const t of eu.transacoes_vendedor) {

        if(t.id_transaction === id)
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
    };
}

//lê um filtro da URL (ex.: /api/produtos?texto=bolo -> "bolo")
//se não veio, veio vazio ou veio repetido (?texto=a&texto=b vira lista), devolve undefined
function ler_query(valor: unknown): string | undefined {

    if(typeof valor === "string" && valor.trim() !== "")
        return valor.trim();

    return undefined;
}

const app = express();

app.use(express.json()); // faz o express transformar o corpo JSON da requisição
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
        telefone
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

    //o criar_produto do usuário já coloca ele como vendedor
    //com tipo vira comida, sem tipo vira produto geral
    const novo_produto = eu.criar_produto(dados.nome, dados.preco, dados.quantidade, dados.inicio, dados.fim, dados.tipo);

    mercado.produtos.push(novo_produto); //o criar_produto só cria, quem guarda no mercado é a rota
    salvar(); //grava no banco

    res.status(201).json(produto_json(novo_produto));
})

//rota para buscar os próprios produtos (usada pelo frontend para preencher seu perfil)
//é só dar um get onde já fazemos o post para criar o produto
app.get("/api/minha-loja/produtos", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //o exigir_login já achou quem está logado

    const meus_produtos = [];

    //pego só os produtos em que o vendedor é quem está logado
    for(const prod of mercado.produtos) {

        if(prod.vendedor === eu) //compara o objeto: é o mesmo usuário que está no mercado
            meus_produtos.push(produto_json(prod));
    }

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

    //edito o próprio objeto (assim as reservas que apontam pra ele continuam valendo)
    prod.nome = dados.nome;
    prod.preco = dados.preco;
    prod.quantidade = dados.quantidade;
    prod.horario_inicio = dados.inicio;
    prod.horario_final = dados.fim;

    if(prod instanceof comida && dados.tipo)
        prod.tipo = dados.tipo;

    salvar();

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

    //se alguém reservou esse produto, apagar deixaria a reserva apontando pra um produto que não existe
    //(e o banco nem deixaria salvar, porque a tabela transacoes aponta pra tabela produtos)
    for(const t of eu.transacoes_vendedor) {

        if(t.produto === prod)
            return res.status(409).json({ erro: { codigo: "TEM_RESERVAS", mensagem: "Esse produto tem reservas em andamento. Resolva as reservas antes de remover." } });
    }

    //tiro o produto da lista do mercado
    const posicao = mercado.produtos.indexOf(prod); //indexOf: em que posição da lista ele está
    mercado.produtos.splice(posicao, 1); //splice(posição, 1): remove 1 item a partir dessa posição

    salvar(); //como o salvar regrava a tabela inteira, o produto some do banco também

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

    prod.quantidade += delta;
    salvar();

    res.json(produto_json(prod));
})


//a partir daqui tá só cuidando das reservas :) 

//rota de reserva: o cliente logado reserva uma quantidade de um produto

app.post("/api/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario; //quem está reservando é o cliente

    const {
        produtoId,
        quantidade
    } = req.body ?? {};

    if(typeof produtoId !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe o produtoId." } });

    if(typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade <= 0)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A quantidade precisa ser um número inteiro maior que zero." } });

    const prod = achar_produto(produtoId);

    if(!prod)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Produto não encontrado." } });

    if(prod.vendedor === eu)
        return res.status(400).json({ erro: { codigo: "PRODUTO_PROPRIO", mensagem: "Você não pode reservar o seu próprio produto." } });

    if(prod.quantidade < quantidade)
        return res.status(409).json({ erro: { codigo: "ESTOQUE_INSUFICIENTE", mensagem: `Só tem ${prod.quantidade} disponível.` } });

    //o reserva do usuário cria a transação, tira do estoque e coloca nas listas do cliente e do vendedor
    const nova = eu.reserva(prod, quantidade);

    if(!nova) //não deveria acontecer depois das validações acima, mas o reserva pode recusar
        return res.status(409).json({ erro: { codigo: "RESERVA_RECUSADA", mensagem: "Não foi possível reservar esse produto." } });

    salvar();

    res.status(201).json(reserva_json(nova));
})

//rota das minhas reservas como cliente (o que eu reservei)

app.get("/api/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const minhas_reservas = [];

    for(const t of eu.transacoes_cliente) {
        minhas_reservas.push(reserva_json(t));
    }

    res.json(minhas_reservas);
})

//rota das reservas que eu recebi como vendedor (o que reservaram de mim)

app.get("/api/minha-loja/reservas", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;

    const reservas_recebidas = [];

    for(const t of eu.transacoes_vendedor) {
        reservas_recebidas.push(reserva_json(t));
    }

    res.json(reservas_recebidas);
})

//rota pro vendedor aceitar a reserva (PENDENTE -> CONFIRMADA)

app.post("/api/reservas/:id/confirmar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id));

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    if(t.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Só o vendedor pode confirmar a reserva." } });

    if(t.confirmacao_vendedor)
        return res.status(409).json({ erro: { codigo: "JA_CONFIRMADA", mensagem: "Essa reserva já foi confirmada." } });

    eu.confirmar_venda(t);
    salvar();

    res.json(reserva_json(t));
})

//rota pro vendedor marcar a reserva como paga (PENDENTE ou CONFIRMADA -> CONCLUIDA)
//quem garante que recebeu o dinheiro é o vendedor, então não é responsabilidade do cliente

app.post("/api/reservas/:id/concluir", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id));

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    if(t.vendedor !== eu)
        return res.status(403).json({ erro: { codigo: "SEM_PERMISSAO", mensagem: "Só o vendedor pode marcar a reserva como paga." } });

    //o marcar_como_paga finaliza a venda: conta a compra/venda e tira a transação das listas
    //se ainda estava PENDENTE, marcar como paga já vale como aceitar
    eu.marcar_como_paga(t);
    salvar();

    //a transação não existe mais nas listas, então mando o status final na mão
    res.json(reserva_json(t, "CONCLUIDA"));
})

//rota pra cancelar a reserva. o estoque volta pro produto
//o cliente pode desistir e o vendedor pode cancelar à força, em qualquer momento antes de marcar como paga
//(PENDENTE ou CONFIRMADA: depois de paga a transação já saiu das listas, então dá 404)
//decisão do grupo: o cliente pode cancelar mesmo depois de confirmada, porque o aluno pode ter um imprevisto e sair da faculdade

app.post("/api/reservas/:id/cancelar", exigir_login, (req, res) => {

    const eu: usuario = res.locals.usuario;
    const t = achar_reserva(eu, String(req.params.id)); //o achar_reserva já garante que eu sou o cliente ou o vendedor

    if(!t)
        return res.status(404).json({ erro: { codigo: "NAO_ENCONTRADO", mensagem: "Reserva não encontrada." } });

    eu.cancelar_reserva(t); //tira das listas, para o timer de expiração e devolve a quantidade pro estoque
    salvar();

    res.json(reserva_json(t, "CANCELADA"));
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

        if(prod.vendedor === vendedor)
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
        telefone
    } = req.body ?? {};

    //undefined = não veio, então não mexe nesse campo
    if(nome !== undefined && (typeof nome !== "string" || nome.trim() === ""))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O nome não pode ficar vazio." } });

    if(telefone !== undefined && typeof telefone !== "string")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O telefone precisa ser um texto." } });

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

    let total_produtos = 0;
    let produtos_ativos = 0; //com estoque
    let produtos_esgotados = 0; //estoque 0
    let disponiveis_agora = 0; //com estoque e dentro do horário

    for(const prod of mercado.produtos) {

        if(prod.vendedor !== eu)
            continue; //continue: pula pro próximo produto do for

        total_produtos++;

        if(prod.quantidade > 0)
            produtos_ativos++;
        else
            produtos_esgotados++;

        if(prod.esta_disponivel(agora))
            disponiveis_agora++;
    }

    let reservas_pendentes = 0;
    let reservas_confirmadas = 0;

    for(const t of eu.transacoes_vendedor) {

        if(status_reserva(t) === "PENDENTE")
            reservas_pendentes++;
        else if(status_reserva(t) === "CONFIRMADA")
            reservas_confirmadas++;
    }

    res.json({
        totalProdutos: total_produtos,
        produtosAtivos: produtos_ativos,
        produtosEsgotados: produtos_esgotados,
        produtosDisponiveisAgora: disponiveis_agora,
        reservasPendentes: reservas_pendentes,
        reservasConfirmadas: reservas_confirmadas,
        vendasTotais: eu.numero_de_vendas, //vendas do dia e faturamento precisam do histórico de transações (ainda não existe)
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

        //categorias: só comida tem tipo, então produto geral nunca passa nesse filtro
        if(lista_categorias.length > 0 && !(prod instanceof comida && lista_categorias.includes(prod.tipo.toLowerCase())))
            continue;

        if(preco_min !== undefined && prod.preco < preco_min)
            continue;

        if(preco_max !== undefined && prod.preco > preco_max)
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
        encontrados.reverse(); //os produtos ficam no mercado na ordem em que foram criados, então ao contrário = mais novos primeiro

    const resultado = [];

    for(const prod of encontrados) {
        resultado.push(produto_json(prod));
    }

    res.json(resultado);
})

app.listen(3000, () => console.log("api está rodando em localhost:3000")); //vai escutar na porta 3000

