import { sqliteBanco, type mercado, usuario } from "./classes.ts";
import { chat, conversa, mensagem } from "./chat.ts";

// =========================
// Repositório SQLite do chat
// =========================
// Segue o mesmo jeito dos outros repositórios sqlite de classes.ts (salvar apaga e regrava tudo).
// As tabelas do chat são criadas aqui mesmo, para não precisar mexer no sqliteBanco.

export interface conversadata {
    id_conversa: string;
    id_usuario1: string;
    id_usuario2: string;
    id_produto: string | null;//null quando a conversa não é sobre um produto
}

export interface mensagemdata {
    id_mensagem: string;
    id_conversa: string;
    id_autor: string;
    texto: string;
    enviada_em: number;
    lida: boolean;
}

export class sqliteChatRepositorio {
    constructor(private readonly banco: sqliteBanco) {
        this.criar_tabelas();
    }

    private criar_tabelas(): void {
        //sem FOREIGN KEY para usuarios e produtos: os repositórios deles apagam e regravam as tabelas,
        //e um produto vendido pode sumir enquanto a conversa sobre ele continua existindo
        this.banco.db.exec('CREATE TABLE IF NOT EXISTS conversas(id_conversa TEXT PRIMARY KEY, id_usuario1 TEXT NOT NULL, id_usuario2 TEXT NOT NULL, id_produto TEXT)');
        this.banco.db.exec('CREATE TABLE IF NOT EXISTS mensagens(id_mensagem TEXT PRIMARY KEY, id_conversa TEXT NOT NULL, id_autor TEXT NOT NULL, texto TEXT NOT NULL, enviada_em INTEGER NOT NULL, lida INTEGER NOT NULL, FOREIGN KEY(id_conversa) REFERENCES conversas(id_conversa))');
    }

    salvar(c: chat): void {
        this.banco.db.exec('DELETE FROM mensagens');//apaga mensagens antes, porque elas dependem das conversas
        this.banco.db.exec('DELETE FROM conversas');
        const inserir_conversa = this.banco.db.prepare('INSERT INTO conversas(id_conversa, id_usuario1, id_usuario2, id_produto) VALUES(:id_conversa, :id_usuario1, :id_usuario2, :id_produto)');
        const inserir_mensagem = this.banco.db.prepare('INSERT INTO mensagens(id_mensagem, id_conversa, id_autor, texto, enviada_em, lida) VALUES(:id_mensagem, :id_conversa, :id_autor, :texto, :enviada_em, :lida)');
        for (const conv of c.todas_as_conversas()) {
            inserir_conversa.run({
                id_conversa: conv.id_conversa,
                id_usuario1: conv.usuario1.id_user,
                id_usuario2: conv.usuario2.id_user,
                id_produto: conv.produto?.id_produto ?? null
            });
            for (const m of conv.todas_as_mensagens()) {
                inserir_mensagem.run({
                    id_mensagem: m.id_mensagem,
                    id_conversa: conv.id_conversa,
                    id_autor: m.autor.id_user,
                    texto: m.texto,
                    enviada_em: m.enviada_em,
                    lida: m.lida ? 1 : 0//sql não tem booleano
                });
            }
        }
    }

    carregar_conversas(): conversadata[] {
        return this.banco.db.prepare('SELECT * FROM conversas ORDER BY rowid').all() as unknown as conversadata[];
    }

    carregar_mensagens(): mensagemdata[] {
        const linhas = this.banco.db.prepare('SELECT * FROM mensagens ORDER BY enviada_em, rowid').all() as unknown as Array<{
            id_mensagem: string;
            id_conversa: string;
            id_autor: string;
            texto: string;
            enviada_em: number;
            lida: number;
        }>;
        return linhas.map(l => ({ ...l, lida: l.lida !== 0 }));//volta a ser true ou false
    }

    // Monta o chat com os objetos de verdade. Precisa do mercado já carregado (usuarios e produtos).
    carregar(m: mercado): chat {
        const usuarios = new Map<string, usuario>(m.usuarios.map(u => [u.id_user, u]));
        const produtos = new Map(m.produtos.map(p => [p.id_produto, p]));

        const buscar_usuario = (id: string): usuario => {
            const u = usuarios.get(id);
            if (!u) throw new Error(`Usuario ${id} não encontrado`);
            return u;
        };

        //agrupa as mensagens por conversa
        const mensagens_por_conversa = new Map<string, mensagem[]>();
        for (const d of this.carregar_mensagens()) {
            const lista = mensagens_por_conversa.get(d.id_conversa) ?? [];
            lista.push(new mensagem(buscar_usuario(d.id_autor), d.texto, d.id_mensagem, d.enviada_em, d.lida));
            mensagens_por_conversa.set(d.id_conversa, lista);
        }

        const conversas = this.carregar_conversas().map(d => new conversa(
            buscar_usuario(d.id_usuario1),
            buscar_usuario(d.id_usuario2),
            d.id_produto ? produtos.get(d.id_produto) : undefined,//se o produto já saiu do mercado, a conversa fica sem produto
            d.id_conversa,
            mensagens_por_conversa.get(d.id_conversa)
        ));
        return new chat(conversas);
    }
}
