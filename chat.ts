import crypto from "node:crypto";
import { usuario, type produto } from "./classes.ts";

// =========================
// Chat entre comprador e vendedor
// =========================
// Itens da aba Outros (classe geral) são negociados só por aqui.
// Este arquivo só depende de classes.ts, para ficar fácil de mesclar com o resto do grupo.

export const TAMANHO_MAXIMO_MENSAGEM = 1000;

export class mensagem {
    readonly id_mensagem: string;
    readonly autor: usuario;
    readonly texto: string;
    readonly enviada_em: number;
    private _lida: boolean;//privado: só muda pelo método marcar_como_lida

    constructor(
        autor: usuario,
        texto: string,
        id_mensagem?: string,//os 3 últimos só são usados se vierem do banco
        enviada_em?: number,
        lida?: boolean
    ) {
        this.id_mensagem = id_mensagem ?? crypto.randomUUID();
        this.autor = autor;
        this.texto = texto;
        this.enviada_em = enviada_em ?? Date.now();
        this._lida = lida ?? false;
    }

    get lida(): boolean {
        return this._lida;
    }

    marcar_como_lida(): void {
        this._lida = true;
    }
}

export class conversa {
    readonly id_conversa: string;
    readonly usuario1: usuario;
    readonly usuario2: usuario;
    readonly produto?: produto;//contexto opcional da conversa
    private mensagens: mensagem[];//privado: ninguém de fora mexe direto na lista

    constructor(
        usuario1: usuario,
        usuario2: usuario,
        produto?: produto,
        id_conversa?: string,//os 2 últimos só são usados se vierem do banco
        mensagens?: mensagem[]
    ) {
        if (usuario1.id_user === usuario2.id_user) {
            throw new Error("Não é possível abrir uma conversa consigo mesmo.");
        }
        //se a conversa é sobre um produto, um dos dois tem que ser o vendedor dele
        if (produto && produto.vendedor.id_user !== usuario1.id_user && produto.vendedor.id_user !== usuario2.id_user) {
            throw new Error("A conversa sobre um produto precisa incluir o vendedor dele.");
        }
        this.id_conversa = id_conversa ?? crypto.randomUUID();
        this.usuario1 = usuario1;
        this.usuario2 = usuario2;
        this.produto = produto;
        this.mensagens = mensagens ? [...mensagens] : [];
    }

    participa(u: usuario): boolean {
        return u.id_user === this.usuario1.id_user || u.id_user === this.usuario2.id_user;
    }

    // devolve o outro participante (útil para mostrar "conversa com fulano")
    outro_participante(u: usuario): usuario | undefined {
        if (!this.participa(u)) return undefined;
        return u.id_user === this.usuario1.id_user ? this.usuario2 : this.usuario1;
    }

    enviar(autor: usuario, texto: string): mensagem {
        if (!this.participa(autor)) {
            throw new Error("Só quem participa da conversa pode enviar mensagens.");
        }
        const limpo = texto.trim();
        if (limpo === "") throw new Error("A mensagem não pode ser vazia.");
        if (limpo.length > TAMANHO_MAXIMO_MENSAGEM) {
            throw new Error(`A mensagem pode ter no máximo ${TAMANHO_MAXIMO_MENSAGEM} caracteres.`);
        }
        const nova = new mensagem(autor, limpo);
        this.mensagens.push(nova);
        return nova;
    }

    // Marca como lidas as mensagens que o OUTRO usuário mandou
    marcar_como_lidas(leitor: usuario): void {
        if (!this.participa(leitor)) return;
        for (const m of this.mensagens) {
            if (m.autor.id_user !== leitor.id_user) m.marcar_como_lida();
        }
    }

    nao_lidas(leitor: usuario): number {
        if (!this.participa(leitor)) return 0;
        return this.mensagens.filter(
            m => !m.lida && m.autor.id_user !== leitor.id_user
        ).length;
    }

    // Só quem participa pode ler. Ler marca as mensagens do outro como lidas.
    ler(leitor: usuario): readonly mensagem[] {
        if (!this.participa(leitor)) return [];
        this.marcar_como_lidas(leitor);
        return [...this.mensagens];//devolve uma cópia, então quem recebe não altera a lista original
    }

    ultima_mensagem(): mensagem | undefined {
        return this.mensagens[this.mensagens.length - 1];
    }

    // usado pelo repositório para salvar (não marca nada como lido)
    todas_as_mensagens(): readonly mensagem[] {
        return [...this.mensagens];
    }
}

export class chat {
    private conversas: conversa[];

    constructor(conversas?: conversa[]) {//conversas só é usado se vier do banco
        this.conversas = conversas ? [...conversas] : [];
    }

    // Reaproveita a conversa se já existir entre os dois (sobre o mesmo produto)
    abrir_conversa(u1: usuario, u2: usuario, produto?: produto): conversa {
        //confere antes de procurar: se u1 e u2 são a mesma pessoa, o find abaixo acharia uma conversa dela com outra pessoa
        if (u1.id_user === u2.id_user) {
            throw new Error("Não é possível abrir uma conversa consigo mesmo.");
        }
        const existente = this.conversas.find(c =>
            c.participa(u1) && c.participa(u2) &&
            c.produto?.id_produto === produto?.id_produto
        );
        if (existente) return existente;

        const nova = new conversa(u1, u2, produto);//o construtor valida as regras
        this.conversas.push(nova);
        return nova;
    }

    // atalho para o comprador falar com o vendedor de um produto
    conversar_com_vendedor(comprador: usuario, item: produto): conversa {
        return this.abrir_conversa(comprador, item.vendedor, item);
    }

    buscar_conversa(id_conversa: string): conversa | undefined {
        return this.conversas.find(c => c.id_conversa === id_conversa);
    }

    // conversas do usuário, da mais recente para a mais antiga
    conversas_do_usuario(u: usuario): conversa[] {
        return this.conversas
            .filter(c => c.participa(u))
            .sort((a, b) => (b.ultima_mensagem()?.enviada_em ?? 0) - (a.ultima_mensagem()?.enviada_em ?? 0));
    }

    total_nao_lidas(u: usuario): number {
        return this.conversas_do_usuario(u).reduce((soma, c) => soma + c.nao_lidas(u), 0);
    }

    // usado pelo repositório para salvar
    todas_as_conversas(): readonly conversa[] {
        return [...this.conversas];
    }

    exibir(c: conversa, leitor: usuario): void {
        console.log(`\n--- Conversa${c.produto ? " sobre " + c.produto.nome : ""} ---`);
        for (const m of c.ler(leitor)) {
            const hora = new Date(m.enviada_em).toLocaleTimeString("pt-BR");
            console.log(`[${hora}] ${m.autor.nome}: ${m.texto}`);
        }
    }
}
