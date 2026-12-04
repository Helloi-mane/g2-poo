// murilao ta trampando muito aq rpz falem cmg antes de mexer pls B)


import express, { type Request, type Response, type NextFunction } from "express"; //biblioteca que simplifica as rotas da API
//Request, Response e NextFunction são só os tipos do req, do res e do next (pra usar fora das rotas)

import crypto from "node:crypto"; //pra gerar o token aleatório da sessão

import { carregar_mercado, comida, usuario, produto, salvar_mercado_sqlite, sqliteBanco, horario, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio } from "./classes.ts" //chamando as classes do outro arquivo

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

    const {
        nome,
        preco,
        quantidade,
        horaInicio,
        horaFim,
        tipo
    } = req.body ?? {};

    const inicio = ler_hora(horaInicio);
    const fim = ler_hora(horaFim);

    if(typeof nome !== "string" || nome.trim() === "")
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe o nome do produto." } });

    if(typeof preco !== "number" || preco <= 0)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O preço precisa ser um número maior que zero." } });

    if(!Number.isInteger(quantidade) || quantidade < 0) //isInteger: número sem casa decimal
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A quantidade precisa ser um número inteiro (0 ou mais)." } });

    if(!inicio || !fim)
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "Informe horaInicio e horaFim no formato HH:MM." } });

    if(fim.em_minutos() <= inicio.em_minutos())
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "A hora de fim precisa ser depois da hora de início." } });

    //tipo é opcional: se vier, tem que ser um texto (ex.: Doce, Salgado)
    if(tipo !== undefined && tipo !== null && (typeof tipo !== "string" || tipo.trim() === ""))
        return res.status(400).json({ erro: { codigo: "DADOS_INVALIDOS", mensagem: "O tipo precisa ser um texto (ex.: Doce, Salgado)." } });

    //o criar_produto do usuário já coloca ele como vendedor
    //com tipo vira comida, sem tipo vira produto geral
    const novo_produto = eu.criar_produto(nome.trim(), preco, quantidade, inicio, fim, tipo ? tipo.trim() : undefined);

    mercado.produtos.push(novo_produto); //o criar_produto só cria, quem guarda no mercado é a rota
    salvar(); //grava no banco

    res.status(201).json(produto_json(novo_produto));
})

app.listen(3000, () => console.log("api está rodando em localhost:3000")); //vai escutar na porta 3000

