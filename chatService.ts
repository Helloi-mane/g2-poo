import {
    usuario, horario, type produto, type mercado,
    sqliteBanco, sqliteUsuarioRepositorio, sqliteProdutosRepositorio, sqliteTransacaoRepositorio,
    carregar_mercado, salvar_mercado_sqlite
} from "./classes.ts";
import { chat, conversa, mensagem } from "./chat.ts";
import { sqliteChatRepositorio } from "./chatRepositorio.ts";

// =========================
// Serviço do chat
// =========================
// Fica entre o menu (menuChat.ts) e as classes do chat.
// O menu nunca mexe direto no banco: pede tudo pra cá e recebe um ResultadoOperacao.

// Mesmo formato do ResultadoOperacao da Helo (vendedorservice.ts), pra dar pra juntar depois
export interface ResultadoOperacao<T = void> {
    sucesso: boolean;
    mensagem: string;
    dados?: T;
}

export class chatService {
    private readonly repo_usuarios: sqliteUsuarioRepositorio;
    private readonly repo_produtos: sqliteProdutosRepositorio;
    private readonly repo_transacoes: sqliteTransacaoRepositorio;
    private readonly repo_chat: sqliteChatRepositorio;
    private mercado: mercado;
    private conversas: chat;

    constructor(private readonly banco: sqliteBanco) {
        this.repo_usuarios = new sqliteUsuarioRepositorio(banco);
        this.repo_produtos = new sqliteProdutosRepositorio(banco);
        this.repo_transacoes = new sqliteTransacaoRepositorio(banco);
        this.repo_chat = new sqliteChatRepositorio(banco);
        this.mercado = carregar_mercado(this.repo_usuarios, this.repo_produtos, this.repo_transacoes);
        this.conversas = this.repo_chat.carregar(this.mercado);
    }

    // Lê tudo de novo do banco. Assim, com dois terminais abertos, um vê o que o outro mandou.
    recarregar(): void {
        this.mercado = carregar_mercado(this.repo_usuarios, this.repo_produtos, this.repo_transacoes);
        this.conversas = this.repo_chat.carregar(this.mercado);
    }

    private salvar_chat(): void {
        //o repositório do chat apaga e regrava tudo, então faz isso dentro de uma transação
        this.banco.db.exec("BEGIN TRANSACTION");
        try {
            this.repo_chat.salvar(this.conversas);
            this.banco.db.exec("COMMIT");
        } catch (erro) {
            this.banco.db.exec("ROLLBACK");
            throw erro;
        }
    }

    private salvar_mercado(): void {
        salvar_mercado_sqlite(this.mercado, this.banco, this.repo_usuarios, this.repo_produtos, this.repo_transacoes);
    }

    // transforma um erro lançado pelas classes em um ResultadoOperacao com a mensagem dele
    private falha<T>(erro: unknown): ResultadoOperacao<T> {
        return { sucesso: false, mensagem: erro instanceof Error ? erro.message : String(erro) };
    }

    buscar_usuario(id_user: string): usuario | undefined {
        return this.mercado.usuarios.find(u => u.id_user === id_user);
    }

    private buscar_por_email(email: string): usuario | undefined {
        const normalizado = email.trim().toLowerCase();
        return this.mercado.usuarios.find(u => u.email === normalizado);
    }

    // ---------- Login e cadastro ----------

    entrar(email: string, senha: string): ResultadoOperacao<usuario> {
        this.recarregar();
        const u = this.buscar_por_email(email);
        if (!u || !u.verificar_senha(senha)) {
            return { sucesso: false, mensagem: "Email ou senha incorretos." };
        }
        return { sucesso: true, mensagem: `Bem-vindo(a), ${u.nome}!`, dados: u };
    }

    cadastrar(nome: string, email: string, telefone: string, senha: string): ResultadoOperacao<usuario> {
        this.recarregar();
        try {
            if (nome.trim() === "") return { sucesso: false, mensagem: "O nome não pode ser vazio." };
            const novo = usuario.cadastrar(nome.trim(), email, telefone.trim(), senha);//valida email @unifesp.br e senha
            if (this.buscar_por_email(novo.email)) {
                return { sucesso: false, mensagem: "Já existe um usuário com esse email." };
            }
            this.mercado.usuarios.push(novo);
            this.salvar_mercado();
            return { sucesso: true, mensagem: `Usuário ${novo.nome} cadastrado.`, dados: novo };
        } catch (erro) {
            return this.falha(erro);
        }
    }

    // Cria dois usuários e um produto de cada pra testar o chat sem ter que cadastrar tudo na mão.
    // Senha dos dois: 12345678
    criar_exemplos(): ResultadoOperacao {
        this.recarregar();
        const exemplos = [
            { nome: "Ana", email: "ana@unifesp.br", telefone: "11911111111", produto: "Livro de Cálculo 1" },
            { nome: "Bruno", email: "bruno@unifesp.br", telefone: "11922222222", produto: "Calculadora científica" },
        ];
        const criados: string[] = [];
        for (const e of exemplos) {
            if (this.buscar_por_email(e.email)) continue;//já existe, não cria de novo
            const u = usuario.cadastrar(e.nome, e.email, e.telefone, "12345678");
            this.mercado.usuarios.push(u);
            //produto disponível o dia todo, só pra ter sobre o que conversar
            this.mercado.produtos.push(u.criar_produto(e.produto, 30, 1, new horario(0, 0), new horario(23, 59)));
            criados.push(e.email);
        }
        if (criados.length === 0) {
            return { sucesso: true, mensagem: "Os usuários de exemplo já existem (senha: 12345678)." };
        }
        this.salvar_mercado();
        return { sucesso: true, mensagem: `Criados: ${criados.join(", ")} (senha: 12345678).` };
    }

    // ---------- Conversas ----------

    conversas_do_usuario(u: usuario): conversa[] {
        this.recarregar();
        const atual = this.buscar_usuario(u.id_user) ?? u;
        return this.conversas.conversas_do_usuario(atual);
    }

    total_nao_lidas(u: usuario): number {
        return this.conversas.total_nao_lidas(u);
    }

    nao_lidas(c: conversa, u: usuario): number {
        return c.nao_lidas(u);
    }

    // produtos que o usuário pode perguntar sobre (os de outras pessoas)
    produtos_de_outros(u: usuario): produto[] {
        this.recarregar();
        return this.mercado.produtos.filter(p => p.vendedor.id_user !== u.id_user);
    }

    conversar_com_vendedor(comprador: usuario, item: produto): ResultadoOperacao<conversa> {
        try {
            const atual = this.buscar_usuario(comprador.id_user) ?? comprador;
            const c = this.conversas.conversar_com_vendedor(atual, item);
            this.salvar_chat();
            return { sucesso: true, mensagem: `Conversa com ${item.vendedor.nome} sobre ${item.nome}.`, dados: c };
        } catch (erro) {
            return this.falha(erro);
        }
    }

    conversar_com_usuario(u: usuario, email_outro: string): ResultadoOperacao<conversa> {
        this.recarregar();
        const outro = this.buscar_por_email(email_outro);
        if (!outro) return { sucesso: false, mensagem: "Nenhum usuário com esse email." };
        try {
            const atual = this.buscar_usuario(u.id_user) ?? u;
            const c = this.conversas.abrir_conversa(atual, outro);
            this.salvar_chat();
            return { sucesso: true, mensagem: `Conversa com ${outro.nome}.`, dados: c };
        } catch (erro) {
            return this.falha(erro);
        }
    }

    // Lê a conversa de novo do banco, marca como lidas as mensagens do outro e salva isso
    ler(id_conversa: string, leitor: usuario): ResultadoOperacao<readonly mensagem[]> {
        this.recarregar();
        const c = this.conversas.buscar_conversa(id_conversa);
        const atual = this.buscar_usuario(leitor.id_user);
        if (!c || !atual) return { sucesso: false, mensagem: "Conversa não encontrada." };
        if (!c.participa(atual)) return { sucesso: false, mensagem: "Você não participa dessa conversa." };
        const lidas = c.ler(atual);
        this.salvar_chat();
        return { sucesso: true, mensagem: "", dados: lidas };
    }

    enviar(id_conversa: string, autor: usuario, texto: string): ResultadoOperacao<mensagem> {
        this.recarregar();//pega mensagens que o outro mandou antes, pra não apagar elas ao salvar
        const c = this.conversas.buscar_conversa(id_conversa);
        const atual = this.buscar_usuario(autor.id_user);
        if (!c || !atual) return { sucesso: false, mensagem: "Conversa não encontrada." };
        try {
            const m = c.enviar(atual, texto);//as regras (vazia, tamanho, participante) ficam na classe conversa
            this.salvar_chat();
            return { sucesso: true, mensagem: "Mensagem enviada.", dados: m };
        } catch (erro) {
            return this.falha(erro);
        }
    }
}

