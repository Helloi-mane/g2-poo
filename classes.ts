const cinco_dias_ms = 5 * 24 * 60 * 60 * 1000
//rodar npm install --save-dev @types/node
import { DatabaseSync } from "node:sqlite";

import { setTimeout } from "node:timers";

import crypto from "node:crypto";

import {
  existsSync,
  readFileSync,
  writeFileSync
} from "node:fs";

import {
  createInterface
} from "node:readline/promises";

import {
  stdin as input,
  stdout as output
} from "node:process";

//Interfaces

interface horariodata{
    horas:number;
    minutos:number;
}

interface usuariodata{
    id_user:string;
    nome:string;
    email: string;
    senha_hash:string;
    salt: string;
    numero_telefone:string;
    numero_de_compras:number;
    numero_de_vendas:number;
    id_transacoes_cliente: string[];
    id_transacoes_vendedor: string[];
    curso?:string;//os 3 últimos são opcionais porque bancos antigos não têm
    campus?:string;
    foto_url?:string | null;
}

interface produtodata{
    id_produto:string;
    nome:string;
    preco:number;
    vendedor:string;
    quantidade:number;
    horario_inicio:horariodata;
    horario_final:horariodata;
    tipo_produto:string;
    tipo?:string;
    descricao?:string;//os 6 últimos são opcionais porque bancos antigos não têm
    foto_url?:string;
    categoria?:string;
    criado_em?:number;
    condicao?:string;
    feito_no_dia?:boolean;
    pausado?:boolean;//os 2 últimos são da Helo
    ponto_venda?:string;
}

interface transacaodata{
    id_transaction:string;
    id_vendedor:string;
    id_comprador:string;
    quantidade:number;
    id_produto:string;
    confirmacao_comprador:boolean;
    confirmacao_vendedor:boolean;
    expira_em:number;
    //campos do histórico (relatório). São opcionais porque bancos/arquivos antigos não têm
    status?:status_transacao;
    id_pedido?:string;
    data_criacao?:number;
    data_finalizacao?:number;
    preco_unitario?:number;
    horario_retirada?:number;//quando o cliente disse que vai buscar
    observacao?:string;
}

//pendente: reserva em aberto | concluida: os dois confirmaram | cancelada: cancelou ou expirou
type status_transacao = "pendente" | "concluida" | "cancelada";

interface MercadoData{
    usuarios:usuariodata[];
    produtos:produtodata[];
    transacoes:transacaodata[];
}

interface mercado{
    usuarios: usuario[];
    produtos: produto[];
}

//Repositórios

//todas as transações que precisam ir pro banco: as pendentes e as que já terminaram (histórico do vendedor)
//o Map tira as repetidas, porque uma reserva pendente está nas duas listas
function todas_transacoes(m:mercado):transacao[]{
    const todas = new Map<string, transacao>();
    for(const u of m.usuarios){
        for(const t of u.historico_transacoes) todas.set(t.id_transaction, t);
        for(const t of u.transacoes_vendedor) todas.set(t.id_transaction, t);
    }
    return [...todas.values()];
}

class jsonUsuarioRepositorio{
    constructor(private readonly arquivo:string){}
    existe(): boolean{
        return existsSync(this.arquivo)
    }

    salvar(m : mercado){
        const dados:usuariodata[] = m.usuarios.map(u =>({
            id_user:u.id_user,
            nome:u.nome,
            email:u.email,
            senha_hash:u.senha_hash,
            salt:u.salt,
            numero_telefone:u.numero_telefone,
            numero_de_compras:u.numero_de_compras,
            numero_de_vendas:u.numero_de_vendas,
            id_transacoes_cliente: u.transacoes_cliente.map(x =>x.id_transaction),
            id_transacoes_vendedor: u.transacoes_vendedor.map(x => x.id_transaction)

        }));
        writeFileSync(this.arquivo,JSON.stringify(dados,null,2),"utf-8")
    }

    carregar():usuariodata[]{//retorna os dados do arquivo sem ter criado os usuarios ou coisas do tipo
        if(!this.existe()) return [];
        return JSON.parse(readFileSync(this.arquivo,"utf-8"));
    }
}

class jsonProdutosRepositorio{
    constructor(private readonly arquivo:string){}
    existe(): boolean{
        return existsSync(this.arquivo)
    }

    salvar(m : mercado){
        const dados:produtodata[] = m.produtos.map((u):produtodata =>{//cada chamada retorna um produtodata novo para dados
                const base = {
                id_produto:u.id_produto,
                nome:u.nome,
                preco:u.preco,
                vendedor:u.vendedor.id_user,
                quantidade:u.quantidade,
                horario_inicio:{
                    horas:u.horario_inicio.horas,
                    minutos:u.horario_inicio.minutos
                },
                horario_final:{
                    horas:u.horario_final.horas,
                    minutos:u.horario_final.minutos
                }
            };
        return u instanceof comida//se u for comida, retorna os dados de base, o tipo_produto = comida e o tipo dele
        ?{...base,
            tipo_produto:"comida",
            tipo:u.tipo
        }//se u não for comida, retorna os dados da base e tipo_produto = geral
        : {... base,
            tipo_produto:"geral"
        };
        });
        
        writeFileSync(this.arquivo,JSON.stringify(dados,null,2),"utf-8")
    }

    carregar():produtodata[]{//retorna os dados do arquivo sem ter criado os usuarios ou coisas do tipo
        if(!this.existe()) return [];
        return JSON.parse(readFileSync(this.arquivo,"utf-8"));
    }
}

class jsonTransacaoRepositorio{
    constructor(private readonly arquivo:string){}
    existe(): boolean{
        return existsSync(this.arquivo)
    }

    salvar(m : mercado){
        const transacoes = todas_transacoes(m);//pendentes + histórico
        
        const dados:transacaodata[] = transacoes.map( x => ({
            id_transaction : x.id_transaction,
            id_vendedor : x.vendedor.id_user,
            id_comprador : x.comprador.id_user,
            quantidade : x.quantidade,
            id_produto : x.produto.id_produto,
            confirmacao_comprador : x.confirmacao_comprador,
            confirmacao_vendedor : x.confirmacao_vendedor,
            expira_em : x.expira_em,
            status : x.status,
            id_pedido : x.id_pedido,
            data_criacao : x.data_criacao,
            data_finalizacao : x.data_finalizacao,
            preco_unitario : x.preco_unitario
        }));
        
        writeFileSync(this.arquivo,JSON.stringify(dados,null,2),"utf-8")
    }

    carregar():transacaodata[]{
        if(!this.existe()) return [];
        return JSON.parse(readFileSync(this.arquivo,"utf-8"));
    }
}
//SQLite
class sqliteBanco{
    readonly db:DatabaseSync;//referencia a base de dadoss como db
    constructor(arquivo:string){
        this.db = new DatabaseSync(arquivo);//passa o caminho para um arquivo e nele os dados serão guardados. Caso ele não exiosta,ele será criado
        /*new sqliteBanco("dados.db");              // arquivo na pasta atual
        new sqliteBanco("./data/dados.db");       // em uma subpasta (a pasta precisa existir)
        new sqliteBanco("/home/user/dados.db");   // caminho absoluto*/
        this.criar_tabelas();
    }
    private criar_tabelas():void{
        this.db.exec('CREATE TABLE IF NOT EXISTS usuarios( id_user TEXT PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, senha_hash TEXT NOT NULL, salt TEXT NOT NULL, numero_telefone TEXT NOT NULL, numero_de_compras INTEGER NOT NULL, numero_de_vendas INTEGER NOT NULL);'
        //cria tabela de usuários com todas as colunas
        )
        this.db.exec('CREATE TABLE IF NOT EXISTS produtos(id_produto TEXT PRIMARY KEY, nome TEXT NOT NULL, preco REAL NOT NULL, vendedor TEXT NOT NULL, quantidade INTEGER NOT NULL, inicio_horas INTEGER NOT NULL, inicio_minutos INTEGER NOT NULL, final_horas INTEGER NOT NULL, final_minutos INTEGER NOT NULL, tipo_produto TEXT NOT NULL, tipo TEXT, FOREIGN KEY(vendedor) REFERENCES usuarios(id_user))');
        this.db.exec('CREATE TABLE IF NOT EXISTS transacoes(id_transaction TEXT PRIMARY KEY, id_vendedor TEXT NOT NULL, id_comprador TEXT NOT NULL, quantidade INTEGER NOT NULL, id_produto TEXT NOT NULL, confirmacao_comprador INTEGER NOT NULL, confirmacao_vendedor INTEGER NOT NULL, expira_em INTEGER NOT NULL, FOREIGN KEY (id_vendedor) REFERENCES usuarios(id_user), FOREIGN KEY (id_comprador) REFERENCES usuarios(id_user), FOREIGN KEY (id_produto) REFERENCES produtos(id_produto))');
        this.atualizar_tabela_transacoes();
        this.atualizar_tabela_produtos();
        this.atualizar_tabela_usuarios();
    }

    //colunas que o app precisa (legenda, foto e categoria do produto). Mesmo jeito da Ellen: adiciona sem apagar nada
    private atualizar_tabela_produtos():void{
        const colunas = this.db.prepare("PRAGMA table_info(produtos)").all() as unknown as Array<{name:string}>;
        const existe = (nome:string) => colunas.some(c => c.name === nome);
        if(!existe("descricao")) this.db.exec("ALTER TABLE produtos ADD COLUMN descricao TEXT NOT NULL DEFAULT ''");
        if(!existe("foto_url")) this.db.exec("ALTER TABLE produtos ADD COLUMN foto_url TEXT");
        if(!existe("categoria")) this.db.exec("ALTER TABLE produtos ADD COLUMN categoria TEXT");
        if(!existe("criado_em")) this.db.exec("ALTER TABLE produtos ADD COLUMN criado_em INTEGER");
        if(!existe("condicao")) this.db.exec("ALTER TABLE produtos ADD COLUMN condicao TEXT");
        if(!existe("feito_no_dia")) this.db.exec("ALTER TABLE produtos ADD COLUMN feito_no_dia INTEGER NOT NULL DEFAULT 0");
        if(!existe("pausado")) this.db.exec("ALTER TABLE produtos ADD COLUMN pausado INTEGER NOT NULL DEFAULT 0");
        if(!existe("ponto_venda")) this.db.exec("ALTER TABLE produtos ADD COLUMN ponto_venda TEXT NOT NULL DEFAULT 'A combinar'");
    }

    //colunas do perfil que o app mostra (curso, campus e foto)
    private atualizar_tabela_usuarios():void{
        const colunas = this.db.prepare("PRAGMA table_info(usuarios)").all() as unknown as Array<{name:string}>;
        const existe = (nome:string) => colunas.some(c => c.name === nome);
        if(!existe("curso")) this.db.exec("ALTER TABLE usuarios ADD COLUMN curso TEXT NOT NULL DEFAULT ''");
        if(!existe("campus")) this.db.exec("ALTER TABLE usuarios ADD COLUMN campus TEXT NOT NULL DEFAULT ''");
        if(!existe("foto_url")) this.db.exec("ALTER TABLE usuarios ADD COLUMN foto_url TEXT");
    }

    //colunas do histórico (relatório). Se o unifood.db já existia sem elas, o ALTER TABLE adiciona sem apagar nada
    private atualizar_tabela_transacoes():void{
        const colunas = this.db.prepare("PRAGMA table_info(transacoes)").all() as unknown as Array<{name:string}>;
        const existe = (nome:string) => colunas.some(c => c.name === nome);
        if(!existe("status")) this.db.exec("ALTER TABLE transacoes ADD COLUMN status TEXT NOT NULL DEFAULT 'pendente'");
        if(!existe("id_pedido")) this.db.exec("ALTER TABLE transacoes ADD COLUMN id_pedido TEXT");
        if(!existe("data_criacao")) this.db.exec("ALTER TABLE transacoes ADD COLUMN data_criacao INTEGER");
        if(!existe("data_finalizacao")) this.db.exec("ALTER TABLE transacoes ADD COLUMN data_finalizacao INTEGER");
        if(!existe("preco_unitario")) this.db.exec("ALTER TABLE transacoes ADD COLUMN preco_unitario REAL");
        if(!existe("horario_retirada")) this.db.exec("ALTER TABLE transacoes ADD COLUMN horario_retirada INTEGER");
        if(!existe("observacao")) this.db.exec("ALTER TABLE transacoes ADD COLUMN observacao TEXT");
    }
}

class sqliteUsuarioRepositorio{
    constructor(private readonly banco:sqliteBanco){}//recebe o banco
    salvar(m:mercado){
        //a transação é aberta por salvar_mercado_sqlite (um BEGIN aqui dentro daria erro)
        {
            this.banco.db.exec('DELETE FROM usuarios');//apaga todos os dados da tabela usuarios para evitar repetições
            const inserir = this.banco.db.prepare('INSERT INTO usuarios(id_user, nome, email, senha_hash, salt, numero_telefone, numero_de_compras, numero_de_vendas, curso, campus, foto_url) VALUES(:id_user, :nome, :email, :senha_hash, :salt, :numero_telefone,:numero_de_compras,:numero_de_vendas, :curso, :campus, :foto_url)');
            for(const u of m.usuarios){
                inserir.run({
                    id_user:u.id_user,
                    nome:u.nome,
                    email:u.email,
                    senha_hash:u.senha_hash,
                    salt:u.salt,
                    numero_telefone:u.numero_telefone,
                    numero_de_compras:u.numero_de_compras,
                    numero_de_vendas:u.numero_de_vendas,
                    curso:u.curso,
                    campus:u.campus,
                    foto_url:u.foto_url ?? null//sqlite não aceita undefined
                });
            }
        }
    }
    carregar():usuariodata[]{
        const linhas = this.banco.db.prepare('SELECT * FROM usuarios order by rowid').all() as unknown as Array<{
            //as unknown apaga o tipo original que o linhas receberia e o as Array indfica que o linhas receberá um array cujos elementos serão os seguintes
            id_user:string;
            nome:string;
            email:string;
            senha_hash:string;
            salt:string;
            numero_telefone:string;
            numero_de_compras:number;
            numero_de_vendas:number;
            curso:string;
            campus:string;
            foto_url:string | null;
        }>;
        const transacoes = this.banco.db.prepare("SELECT id_transaction, id_vendedor, id_comprador FROM transacoes WHERE status = 'pendente'").all() as unknown as Array<{
            id_transaction:string;
            id_vendedor:string;
            id_comprador:string;
        }>;
        return linhas.map(linha => ({
            ...linha,//recebe tudo de linhas que já tem
            id_transacoes_cliente:transacoes.filter(t => t.id_comprador === linha.id_user).map(t => t.id_transaction),
            //id_transacoes_ciente vai lá, pega todas as transacoes e filtra pegando aquelas que apresentam o mesmo id entre o comprador e o usuaruo sendo analisado
            //se for igual, então, teremos um vetor com todas as transações do cliente linha e então o id_transacoes_clientes vai receber po id de todas elas
            id_transacoes_vendedor:transacoes.filter(t => t.id_vendedor === linha.id_user).map(t => t.id_transaction)
        }))
    }
}

class sqliteProdutosRepositorio{
    constructor(private readonly banco:sqliteBanco){};
    salvar(m:mercado){
        this.banco.db.exec('DELETE FROM produtos');
        const inserir = this.banco.db.prepare('INSERT INTO produtos(id_produto, nome, preco, vendedor, quantidade, inicio_horas,inicio_minutos, final_horas, final_minutos, tipo_produto, tipo, descricao, foto_url, categoria, criado_em, condicao, feito_no_dia, pausado, ponto_venda) VALUES (:id_produto, :nome, :preco, :vendedor,:quantidade, :inicio_horas, :inicio_minutos, :final_horas, :final_minutos, :tipo_produto, :tipo, :descricao, :foto_url, :categoria, :criado_em, :condicao, :feito_no_dia, :pausado, :ponto_venda)');
        for(const u of m.produtos){
            inserir.run({
                id_produto:u.id_produto,
                nome:u.nome,
                preco:u.preco,
                vendedor:u.vendedor.id_user,
                quantidade:u.quantidade,
                inicio_horas:u.horario_inicio.horas,
                inicio_minutos:u.horario_inicio.minutos,
                final_horas:u.horario_final.horas,
                final_minutos:u.horario_final.minutos,
                tipo_produto:u instanceof comida?"comida": "geral", //se u for de classe comida, tipo_produto recebe "comida". Se não, recebe "geral"
                tipo: u instanceof comida? u.tipo:null,//se u for da classe comida, ent o tipo recebe u.tipo 
                descricao:u.descricao,
                foto_url:u.foto_url ?? null,//sqlite não aceita undefined
                categoria: u instanceof geral? u.categoria:null,//só produto geral tem categoria (comida usa o tipo)
                criado_em:u.criado_em,
                condicao: u instanceof geral? u.condicao:null,//NOVO ou USADO, só produto geral
                feito_no_dia: u instanceof comida && u.feito_no_dia ? 1:0,//sql não tem booleano
                pausado: u.pausado ? 1:0,
                ponto_venda: u.ponto_venda
            });
        }
    }

    carregar():produtodata[]{
        const linhas = this.banco.db.prepare('SELECT * FROM produtos ORDER BY rowid').all() as unknown as Array<{//linhas pegará todas as linhas do banco e retornará como um array com todos os dados
            id_produto: string;
            nome:string;
            preco:number;
            vendedor:string;
            quantidade:number;
            inicio_horas:number;
            inicio_minutos:number;
            final_horas:number;
            final_minutos:number;
            tipo_produto:string;
            tipo:string | null;//pode ser string ou null
            descricao:string;
            foto_url:string | null;
            categoria:string | null;
            criado_em:number | null;
            condicao:string | null;
            feito_no_dia:number;
            pausado:number;
            ponto_venda:string;
        }>;
        return linhas.map(l=>({
            id_produto:l.id_produto,
            nome:l.nome,
            preco:l.preco,
            vendedor:l.vendedor,
            quantidade:l.quantidade,
            horario_inicio:{horas:l.inicio_horas,minutos: l.inicio_minutos},
            horario_final:{horas:l.final_horas,minutos:l.final_minutos},
            tipo_produto: l.tipo_produto,
            tipo:l.tipo ?? undefined,//se n tiver tipo ent é undefined
            descricao:l.descricao,
            foto_url:l.foto_url ?? undefined,
            categoria:l.categoria ?? undefined,
            criado_em:l.criado_em ?? undefined,
            condicao:l.condicao ?? undefined,
            feito_no_dia:l.feito_no_dia !== 0,
            pausado:l.pausado !== 0,
            ponto_venda:l.ponto_venda
        }))
    }
}

class sqliteTransacaoRepositorio{
    constructor(private readonly banco:sqliteBanco){};
    salvar(m:mercado){
        this.banco.db.exec("DELETE FROM transacoes");
        const transacoes = todas_transacoes(m);//pendentes + histórico (concluídas e canceladas)
        const inserir = this.banco.db.prepare("INSERT INTO transacoes(id_transaction, id_vendedor, id_comprador, quantidade, id_produto, confirmacao_comprador, confirmacao_vendedor, expira_em, status, id_pedido, data_criacao, data_finalizacao, preco_unitario, horario_retirada, observacao) VALUES(:id_transaction,:id_vendedor,:id_comprador,:quantidade,:id_produto,:confirmacao_comprador,:confirmacao_vendedor,:expira_em,:status,:id_pedido,:data_criacao,:data_finalizacao,:preco_unitario,:horario_retirada,:observacao)");
        for(const u of transacoes){
            inserir.run({
                id_transaction:u.id_transaction,
                id_vendedor:u.vendedor.id_user,
                id_comprador:u.comprador.id_user,
                quantidade:u.quantidade,
                id_produto:u.produto.id_produto,
                confirmacao_comprador:u.confirmacao_comprador ? 1:0,//como em sql n existe booleano vamos converter pára números
                //? se verdadeiro : se falso
                confirmacao_vendedor:u.confirmacao_vendedor?1:0,
                expira_em:u.expira_em,
                status:u.status,
                id_pedido:u.id_pedido,
                data_criacao:u.data_criacao,
                data_finalizacao:u.data_finalizacao ?? null,//sqlite não aceita undefined
                preco_unitario:u.preco_unitario,
                horario_retirada:u.horario_retirada ?? null,//sqlite não aceita undefined
                observacao:u.observacao ?? null
            });
        }
    }

    carregar():transacaodata[]{
        const linhas = this.banco.db.prepare("SELECT * FROM transacoes ORDER BY rowid").all() as unknown as Array<{
            id_transaction:string;
            id_vendedor:string;
            id_comprador:string;
            quantidade:number;
            id_produto:string;
            confirmacao_comprador:number;
            confirmacao_vendedor:number;
            expira_em:number;
            status:status_transacao;
            id_pedido:string | null;
            data_criacao:number | null;
            data_finalizacao:number | null;
            preco_unitario:number | null;
            horario_retirada:number | null;
            observacao:string | null;
        }>;
        return linhas.map(l=>({
            ...l, confirmacao_comprador: l.confirmacao_comprador !==0,//o !==0 faz ele voltar a ser true pu false. Se for igual a 0 ent é false e se for diferente, true
            confirmacao_vendedor:l.confirmacao_vendedor !==0,
            //linhas antigas têm null nessas colunas: vira undefined e o carregar_mercado completa
            id_pedido:l.id_pedido ?? undefined,
            data_criacao:l.data_criacao ?? undefined,
            data_finalizacao:l.data_finalizacao ?? undefined,
            preco_unitario:l.preco_unitario ?? undefined,
            horario_retirada:l.horario_retirada ?? undefined,
            observacao:l.observacao ?? undefined
        }));
    }
}

//classes

class horario{
    horas:number;
    minutos:number;
    constructor(horas:number, minutos:number){
        this.horas = horas;
        this.minutos = minutos;
    };

    // Quantos minutos se passaram desde a meia-noite. Ex.: 10:30 -> 630
    // Serve para comparar horários com < e >, que não funcionam direto entre objetos
    em_minutos():number{
        return this.horas * 60 + this.minutos;
    }
}

// Murilo: troquei pra classe abstrata, ela guarda o que todo produto tem em comum.
// É abstrata, então não dá pra fazer "new produto(...)" -- só "new geral(...)" ou "new comida(...)".
abstract class produto{
    id_produto:string;
    nome:string;
    preco:number;
    vendedor:usuario;
    quantidade:number;
    horario_inicio:horario;
    horario_final:horario;
    descricao:string = "";//legenda que o vendedor escreve (aparece no feed)
    foto_url?:string;//endereço da foto (ex.: /uploads/abc.webp). undefined = sem foto
    criado_em:number = Date.now();//quando foi publicado (o feed mostra "há 2 h")
    pausado:boolean = false;//da Helo: anúncio pausado some do feed e não pode ser reservado
    ponto_venda:string = "A combinar";//da Helo: onde retirar (ex.: Bloco B)

    constructor(
        nome:string,
        preco:number,
        vendedor:usuario,
        quantidade:number,
        horario_inicio:horario,
        horario_final:horario,
        id_produto?:string//só é usado se vier do banco
    )
    {
        this.id_produto = id_produto ?? crypto.randomUUID();
        this.nome = nome;
        this.preco = preco;
        this.vendedor = vendedor;
        this.quantidade = quantidade;
        this.horario_inicio = horario_inicio;
        this.horario_final = horario_final;
    }

    esta_disponivel(hora: horario): boolean {

        if (!this.pausado && (this.quantidade > 0) && (this.horario_inicio.em_minutos() <= hora.em_minutos()) && (this.horario_final.em_minutos() > hora.em_minutos()))
            return true

        else
            return false
    }
}

// Produto que não é comida: não tem nada além do que herda da mãe
class geral extends produto{
    categoria:string = "";//ex.: LIVROS, ELETRONICOS (comida não precisa: o tipo dela já é a categoria)
    condicao:string = "USADO";//NOVO ou USADO
    constructor(
        nome:string,
        preco:number,
        vendedor:usuario,
        quantidade:number,
        horario_inicio:horario,
        horario_final:horario,
        id_produto?:string//só é usado se vier do banco
    )
    {
        super(nome, preco, vendedor, quantidade, horario_inicio, horario_final, id_produto);
    }
}

// Comida: tudo da mãe + o tipo (doce, salgado...)
class comida extends produto{
    tipo:string;
    feito_no_dia:boolean = false;//aparece o selo "Feito hoje" no app
    constructor(
        nome:string,
        preco:number,
        vendedor:usuario,
        quantidade:number,
        horarioinicio:horario,
        horariofinal:horario,
        tipo:string,
        id_produto?:string//só é usado se vier do banco
    )
    {
        // o tipo vem antes do id aqui, mas a mãe não conhece o tipo: passa só o que é dela
        super(nome, preco, vendedor, quantidade, horarioinicio, horariofinal, id_produto);
        this.tipo = tipo;
    };
}

class transacao{
    private timer?: NodeJS.Timeout;//tipo do setTimeout
    id_transaction:string;
    vendedor:usuario;
    comprador:usuario;
    quantidade:number;
    produto:produto;
    confirmacao_comprador:boolean;
    confirmacao_vendedor:boolean;
    expira_em:number;
    status:status_transacao;
    id_pedido:string;//reservas feitas juntas (mesma compra) usam o mesmo id_pedido
    data_criacao:number;
    data_finalizacao?:number;//quando foi concluída ou cancelada
    preco_unitario:number;//preço do produto na hora da reserva (se o vendedor mudar o preço depois, o histórico não muda)
    horario_retirada?:number;//quando o cliente disse que vai buscar (escolhido no app)
    observacao?:string;//recado do cliente pro vendedor
    constructor(
        vendedor:usuario,
        comprador:usuario,
        quantidade:number, 
        produto:produto,
        private onExpirar:(transacao:transacao)=>void,//descrever tipo de função usa => ao invés de :
        id_transaction?:string,//os 4 últimos só são usados se vierem do banco
        expira_em?:number,
        confirmacao_comprador?:boolean,
        confirmacao_vendedor?:boolean,
        id_pedido?:string
    )//usar private faz a função onExpirar ser criada
    {
        this.expira_em = expira_em ?? Date.now() + cinco_dias_ms;//se veio do banco, mantém o prazo que já tinha

        //espera só o tempo que falta (se já passou, o tempo é 0 e expira logo em seguida)
        const restante = Math.max(this.expira_em - Date.now(), 0);
        this.timer = setTimeout(() => this.onExpirar(this),restante);//o () faz ele esperar para então executar o onExpirar(this), que faz a propria transacao sumir

        //onExpirar é o nome da variável que guarda a funçãp do tipo void que será passada
        this.timer.unref?.();//não impede o Node de encerrar
        //não deixa o timer segurar o programa

        this.id_transaction = id_transaction ?? crypto.randomUUID();
        this.vendedor = vendedor;
        this.comprador = comprador;
        this.produto = produto;
        this.quantidade = quantidade;
        this.confirmacao_comprador = confirmacao_comprador ?? false;
        this.confirmacao_vendedor = confirmacao_vendedor ?? false;
        this.status = "pendente";
        this.id_pedido = id_pedido ?? crypto.randomUUID();
        this.data_criacao = Date.now();
        this.preco_unitario = produto.preco;
    };
    cancelar_timer():void{
        if(this.timer) clearTimeout(this.timer);//cancela o timer
        this.timer = undefined;
    }
}

const TAMANHO_HASH = 64;

function gerar_salt(): string {
    return crypto.randomBytes(16).toString("hex");
}

function gerar_hash(senha: string, salt: string): string {
    return crypto.scryptSync(senha, salt, TAMANHO_HASH).toString("hex")
}

function conferir_senha(senha: string, salt: string, hash_guardado:string): boolean {
// mo daora fazer essa parte aqui :)
    const calculado = Buffer.from(gerar_hash(senha,salt), "hex");
    const guardado = Buffer.from(hash_guardado, "hex");

    return calculado.length === guardado.length && crypto.timingSafeEqual(calculado, guardado)
}

// aceita @unifesp.br (dps vou implementar a confirmação de email)
const EMAIL_UNIFESP = /^[^\s@]+@([a-z0-9-]+\.)*unifesp\.br$/;

function validar_email(email: string): string {
    const normalizado = email.trim().toLowerCase();
    if (!EMAIL_UNIFESP.test(normalizado)) {
        throw new Error("Só são aceitos emails do domínio @unifesp.br.");
    }
    return normalizado;
}

class usuario{
    id_user:string;
    email: string;
    senha_hash:string;
    salt: string;
    nome:string;
    numero_telefone:string;
    numero_de_compras:number;
    numero_de_vendas:number;
    transacoes_cliente: transacao[];
    transacoes_vendedor: transacao[];
    historico_transacoes: transacao[];//vendas deste usuário (pendentes, concluídas e canceladas). Usado no relatório
    curso:string = "";//perfil que aparece no app
    campus:string = "";
    foto_url?:string;
    
    constructor(
        nome:string, 
        email: string,
        numero_telefone:string, 
        senha_hash:string,
        salt: string,
        id_user?: string, //é usado só se vier
        numero_de_compras?: number,//esses dois também, se vierem do banco
        numero_de_vendas?: number
    )
        
    {
        this.email = email;
        this.senha_hash = senha_hash;
        this.salt = salt;
        this.id_user = id_user ?? crypto.randomUUID(); //se não ele gera outro ID sempre que carregar do banco
        this.nome = nome;
        this.numero_telefone = numero_telefone;
        this.numero_de_compras = numero_de_compras ?? 0;
        this.numero_de_vendas = numero_de_vendas ?? 0;
        this.transacoes_cliente = [];
        this.transacoes_vendedor = [];
        this.historico_transacoes = [];
    };

    static cadastrar(nome: string, email:string, telefone: string, senha: string): usuario {

        const email_normalizado = validar_email(email);
        if(senha.length < 8) throw new Error ("A senha precisa ter pelo menos 8 caracteres")
        const salt = gerar_salt();

        // ordem do construtor: (nome, email, telefone, senha_hash, salt)
        return new usuario(nome, email_normalizado, telefone, gerar_hash(senha, salt), salt);
    }

    verificar_senha(senha: string): boolean {
        return conferir_senha(senha, this.salt, this.senha_hash);
    }

    criar_transacao(vendedor : usuario , comprador : usuario, quantidade : number, produto:produto, id_pedido?:string) : transacao{
        const nova = new transacao(vendedor, comprador, quantidade, produto,
            (expirada) => {
                if(this.remover_transacao(expirada)){
                    expirada.produto.quantidade += expirada.quantidade;
                    expirada.status = "cancelada";
                    expirada.data_finalizacao = Date.now();
                    console.log("Transação expirada e removida:", expirada.id_transaction);
                }
            },
            undefined, undefined, undefined, undefined, id_pedido
        );
        return nova;
    }
    
    remover_transacao(t:transacao):boolean{
        const i = t.vendedor.transacoes_vendedor.findIndex(i=>i.id_transaction === t.id_transaction);
        if(i!=-1) t.vendedor.transacoes_vendedor.splice(i,1);

        const j = t.comprador.transacoes_cliente.findIndex((j => j.id_transaction === t.id_transaction));
        if(j!=-1) t.comprador.transacoes_cliente.splice(j,1);
        return i!=-1 && j!=-1;
    }
    
    criar_produto(
        nome: string,
        preco: number,
        quantidade: number,
        horario_inicio: horario,
        horario_final: horario,
        tipo?: string
    ): produto {
        let novo: produto;
        if (tipo) {
            novo = new comida(nome, preco, this, quantidade, horario_inicio, horario_final, tipo);
        } else {
            novo = new geral(nome, preco, this, quantidade, horario_inicio, horario_final);
        }

        return novo;
    }

    cancelar_reserva(t:transacao){
        if(t.status !== "pendente") return;//já concluída ou cancelada
        this.remover_transacao(t);
        t.cancelar_timer();
        t.produto.quantidade += t.quantidade;
        t.status = "cancelada";
        t.data_finalizacao = Date.now();
    }

    //id_pedido: passe o mesmo em todas as reservas da mesma compra (se não passar, cada reserva vira um pedido)
    //devolve a transação criada, ou undefined se não deu pra reservar (assim quem chamou sabe o que aconteceu)
    reserva(item : produto, quantidade : number, id_pedido?:string) : transacao | undefined{
        if (item.pausado) return undefined;//da Helo: anúncio pausado não aceita reserva
        if (item.quantidade - quantidade < 0 || quantidade <= 0) return undefined;
        const nova = this.criar_transacao(item.vendedor , this, quantidade, item, id_pedido);
        item.quantidade -= quantidade;
        this.transacoes_cliente.push(nova);
        item.vendedor.transacoes_vendedor.push(nova);
        item.vendedor.historico_transacoes.push(nova);
        return nova;
    }

    finalizando_compra(t:transacao):void{
        if(!(t.confirmacao_comprador && t.confirmacao_vendedor)) return;//se algum deles não confirmou algo, retorna
        t.cancelar_timer();
        if(!this.remover_transacao(t)) return;//se essa transação não existia no treco deles, não faz mais nada
        t.status = "concluida";
        t.data_finalizacao = Date.now();
        t.comprador.numero_de_compras++;
        t.vendedor.numero_de_vendas++;
    }

    confirmar_compra(transacao:transacao):void{
        if(this.id_user != transacao.comprador.id_user) return;
        transacao.confirmacao_comprador = true;
        this.finalizando_compra(transacao);
    }
    
    //o vendedor marca a reserva como paga: ele recebeu o pagamento, então a parte do comprador está cumprida
    //finaliza a venda na hora, sem depender de o cliente confirmar nada
    marcar_como_paga(transacao:transacao):boolean{
        if(this.id_user != transacao.vendedor.id_user) return false;//só o vendedor pode
        if(transacao.status !== "pendente") return false;//já concluída ou cancelada
        transacao.confirmacao_vendedor = true;
        transacao.confirmacao_comprador = true;//pagou = o comprador fez a parte dele
        this.finalizando_compra(transacao);
        return true;
    }

    confirmar_venda(transacao:transacao):void{
        if(this.id_user != transacao.vendedor.id_user) return;
        transacao.confirmacao_vendedor = true;
        this.finalizando_compra(transacao);
    }

}


function aoExpirar(t:transacao):void{
    if(t.comprador.remover_transacao(t)){
        t.produto.quantidade += t.quantidade;
        t.status = "cancelada";
        t.data_finalizacao = Date.now();
        console.log("Transação expirada e removida:", t.id_transaction);
    }
}//função que quandpo expira a transacao, volta a quantidade ofertada e apaga a transacao da lista do comprador e do vendedor

function carregar_mercado(
    repo_usuarios:sqliteUsuarioRepositorio,
    repo_produtos:sqliteProdutosRepositorio,
    repo_transacoes:sqliteTransacaoRepositorio
    ):mercado{
    const usuarios = new Map<string, usuario>();//usuarios será um objto que contém uma string e um usuario
    for(const d of repo_usuarios.carregar()){
        const u = new usuario(d.nome, d.email, d.numero_telefone, d.senha_hash, d.salt, d.id_user, d.numero_de_compras, d.numero_de_vendas);
        u.curso = d.curso ?? "";
        u.campus = d.campus ?? "";
        u.foto_url = d.foto_url ?? undefined;
        usuarios.set(u.id_user,u);//guarda no objeto usuario o id e o objeto usuário
    }
    
    const buscar_usuario = (id:string):usuario => {
        const u = usuarios.get(id);//u guarda o usuario com o id recebido
        if(!u) throw new Error(`Usuario ${id} não encontrado`)
        return u;
    }
    const produtos = new Map<string, produto>();
    for(const p of repo_produtos.carregar()){//vai criar um produto para todos os produtos do repositorio
        const vendedor = buscar_usuario(p.vendedor);
        const inicio = new horario(p.horario_inicio.horas, p.horario_inicio.minutos);
        const final = new horario(p.horario_final.horas, p.horario_final.minutos);
        const produto:produto = p.tipo_produto === "comida" ? new comida(p.nome, p.preco, vendedor, p.quantidade, inicio, final, p.tipo ?? "")
        //Se o produto for do tipo "comida", criamos ele como uma comida, que contém o tipo de comida se ela é doce ou slagada
        : new geral (p.nome, p.preco,vendedor,p.quantidade,inicio, final)
        //se não for uma comida, então, ele é do tipo geral
        produto.id_produto = p.id_produto;
        produto.descricao = p.descricao ?? "";
        produto.foto_url = p.foto_url;
        produto.criado_em = p.criado_em ?? Date.now();//produto antigo sem data: conta como publicado agora
        if(produto instanceof geral) produto.categoria = p.categoria ?? "";
        if(produto instanceof geral) produto.condicao = p.condicao ?? "USADO";
        if(produto instanceof comida) produto.feito_no_dia = p.feito_no_dia ?? false;
        produto.pausado = p.pausado ?? false;
        produto.ponto_venda = p.ponto_venda ?? "A combinar";
        produtos.set(p.id_produto,produto);
        //cria um meio que array de objetos que contém tanto o id quando o próprio produto 
    }

    for (const a of repo_transacoes.carregar()){
        const vendedor = buscar_usuario(a.id_vendedor);
        const comprador = buscar_usuario(a.id_comprador);
        const prod = produtos.get(a.id_produto);
        if(!prod) throw new Error(`Produtor ${a.id_produto} não encontrado`);

        const novo = new transacao(vendedor, comprador, a.quantidade, prod, aoExpirar);
        novo.cancelar_timer()//evita que o timer da transacao criada comece
        novo.id_transaction = a.id_transaction;
        novo.expira_em = a.expira_em;
        novo.confirmacao_comprador = a.confirmacao_comprador;
        novo.confirmacao_vendedor = a.confirmacao_vendedor;
        novo.status = a.status ?? "pendente";
        novo.id_pedido = a.id_pedido ?? a.id_transaction;//reserva antiga sem pedido: cada uma é um pedido
        novo.data_criacao = a.data_criacao ?? a.expira_em - cinco_dias_ms;//reserva antiga: calcula pela data de expiração
        novo.data_finalizacao = a.data_finalizacao;
        novo.preco_unitario = a.preco_unitario ?? prod.preco;
        novo.horario_retirada = a.horario_retirada;
        novo.observacao = a.observacao;

        vendedor.historico_transacoes.push(novo);
        if(novo.status !== "pendente") continue;//já terminou: fica só no histórico, sem timer

        const restante = Math.max(0,a.expira_em - Date.now());//calcula o tempo que resta até expirar
        setTimeout(() => aoExpirar(novo),restante).unref?.();//unref permite o program terminar mesmo com um timer

        comprador.transacoes_cliente.push(novo);
        vendedor.transacoes_vendedor.push(novo);
    }
    return {
        usuarios:[...usuarios.values()],
        produtos:[...produtos.values()]//retorna todos os usuarios e produtos criados dentro de mercado
    }
}

function salvar_mercado_sqlite(
    m:mercado,
    banco:sqliteBanco,
    repo_usuarios:sqliteUsuarioRepositorio,
    repo_produtos:sqliteProdutosRepositorio,
    repo_transacoes:sqliteTransacaoRepositorio
):void{
    banco.db.exec("BEGIN TRANSACTION");
    try{
        banco.db.exec("PRAGMA defer_foreign_keys = ON");//permite apagar uma tabela msm q ela tenha chaves estrangeiras. Assim, só dará erro se algo como algum produto sem vendedor existir
        repo_usuarios.salvar(m);
        repo_produtos.salvar(m);
        repo_transacoes.salvar(m);
        banco.db.exec("COMMIT");
    }catch(erro){
        banco.db.exec("ROLLBACK");
        throw erro;
    }
}

export {
    usuario, horario, produto, geral, comida, transacao,
    sqliteBanco, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio,
    carregar_mercado, salvar_mercado_sqlite
};
export type { mercado };
