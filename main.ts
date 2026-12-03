// murilao ta trampando muito aq rpz falem cmg antes de mexer pls B)


import express from "express"; //biblioteca que simplifica as rotas da API

import { carregar_mercado, comida, usuario, salvar_mercado_sqlite, sqliteBanco, horario, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio } from "./classes.ts" //chamando as classes do outro arquivo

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
            lista_disponiveis.push({

                //aqui eu to mandando só as info que o frontend precisa

                id: prod.id_produto,
                nome: prod.nome,
                preco: prod.preco,
                quantidade: prod.quantidade,
                horaInicio: hora_texto(prod.horario_inicio),
                horaFim: hora_texto(prod.horario_final),
                tipo: prod instanceof comida ? prod.tipo : null, // só comida tem tipo; null = produto geral

                // do vendedor vai só id e nome (nada de senha_hash, salt, email, telefone)
                vendedor: { id: prod.vendedor.id_user, nome: prod.vendedor.nome },
            });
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
    res.status(201).json({
        id: novo_usuario.id_user,
        nome: novo_usuario.nome,
        email: novo_usuario.email,
        telefone: novo_usuario.numero_telefone,
        numeroDeCompras: novo_usuario.numero_de_compras,
        numeroDeVendas: novo_usuario.numero_de_vendas,
    });
})


app.listen(3000, () => console.log("api está rodando em localhost:3000")); //vai escutar na porta 3000

