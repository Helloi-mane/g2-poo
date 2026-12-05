import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { sqliteBanco, type usuario } from "./classes.ts";
import type { conversa } from "./chat.ts";
import { chatService, type ResultadoOperacao } from "./chatService.ts";

// =========================
// Menu no terminal para testar o chat
// =========================
// Rodar com: deno task chat
// Usa o mesmo banco da API (unifood.db). Dá pra abrir dois terminais, entrar com um usuário
// em cada um e conversar: a opção "atualizar" dentro da conversa mostra o que o outro mandou.

const rl = createInterface({ input, output });

// As linhas digitadas vão para uma fila e perguntar() tira uma de cada vez.
// Assim funciona tanto digitando quanto colando várias linhas de uma vez.
const linhas: string[] = [];
let esperando: ((linha: string | undefined) => void) | undefined;
let entrada_fechou = false;

rl.on("line", (linha) => {
    if (esperando) {
        const resolver = esperando;
        esperando = undefined;
        resolver(linha);
    } else {
        linhas.push(linha);
    }
});
rl.on("close", () => {
    entrada_fechou = true;
    esperando?.(undefined);
});

const banco = new sqliteBanco("unifood.db");
const servico = new chatService(banco);

async function perguntar(texto: string): Promise<string> {
    output.write(texto);
    const linha = linhas.shift() ?? (entrada_fechou
        ? undefined
        : await new Promise<string | undefined>(resolver => { esperando = resolver; }));
    if (linha === undefined) return "0";//se o terminal fechou (Ctrl+D), sai dos menus
    return linha.trim();
}

// mesmo jeito do menu da Helo: mostra a mensagem do ResultadoOperacao
function exibir_feedback(res: ResultadoOperacao<unknown>): void {
    console.log(res.sucesso ? `\n${res.mensagem}` : `\n[erro] ${res.mensagem}`);
}

function hora(ms: number): string {
    return new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

// ---------- Telas antes do login ----------

async function tela_entrar(): Promise<usuario | undefined> {
    const email = await perguntar("Email: ");
    const senha = await perguntar("Senha: ");
    const res = servico.entrar(email, senha);
    exibir_feedback(res);
    return res.dados;
}

async function tela_cadastrar(): Promise<usuario | undefined> {
    const nome = await perguntar("Nome: ");
    const email = await perguntar("Email (@unifesp.br): ");
    const telefone = await perguntar("Telefone: ");
    const senha = await perguntar("Senha (mínimo 8 caracteres): ");
    const res = servico.cadastrar(nome, email, telefone, senha);
    exibir_feedback(res);
    return res.dados;
}

// ---------- Telas do chat ----------

function linha_da_conversa(c: conversa, eu: usuario): string {
    const outro = c.outro_participante(eu);
    const sobre = c.produto ? ` (sobre ${c.produto.nome})` : "";
    const ultima = c.ultima_mensagem();
    const previa = ultima ? ` - "${ultima.texto.slice(0, 30)}"` : " - sem mensagens";
    const nao_lidas = c.nao_lidas(eu);
    const aviso = nao_lidas > 0 ? ` [${nao_lidas} nova(s)]` : "";
    return `${outro?.nome ?? "?"}${sobre}${previa}${aviso}`;
}

async function escolher_conversa(eu: usuario): Promise<conversa | undefined> {
    const conversas = servico.conversas_do_usuario(eu);
    console.log("\n--- SUAS CONVERSAS ---");
    if (conversas.length === 0) {
        console.log("Você ainda não tem conversas.");
        return undefined;
    }
    conversas.forEach((c, i) => console.log(`${i + 1}. ${linha_da_conversa(c, eu)}`));
    const resp = await perguntar("\nNúmero da conversa (ou 0 para voltar): ");
    const indice = Number(resp) - 1;
    if (!Number.isInteger(indice) || indice < 0 || indice >= conversas.length) return undefined;
    return conversas[indice];
}

async function escolher_produto(eu: usuario) {
    const produtos = servico.produtos_de_outros(eu);
    console.log("\n--- PRODUTOS DE OUTROS VENDEDORES ---");
    if (produtos.length === 0) {
        console.log("Nenhum produto de outra pessoa cadastrado. (Use a opção de exemplos no menu inicial.)");
        return undefined;
    }
    produtos.forEach((p, i) =>
        console.log(`${i + 1}. ${p.nome} - R$ ${p.preco.toFixed(2)} | Vendedor: ${p.vendedor.nome}`)
    );
    const resp = await perguntar("\nNúmero do produto (ou 0 para voltar): ");
    const indice = Number(resp) - 1;
    if (!Number.isInteger(indice) || indice < 0 || indice >= produtos.length) return undefined;
    return produtos[indice];
}

function mostrar_mensagens(c: conversa, eu: usuario): void {
    const res = servico.ler(c.id_conversa, eu);//ler também marca as mensagens do outro como lidas
    if (!res.sucesso) {
        exibir_feedback(res);
        return;
    }
    const outro = c.outro_participante(eu);
    console.log(`\n========== Conversa com ${outro?.nome ?? "?"}${c.produto ? " sobre " + c.produto.nome : ""} ==========`);
    const mensagens = res.dados ?? [];
    if (mensagens.length === 0) console.log("(nenhuma mensagem ainda)");
    for (const m of mensagens) {
        const quem = m.autor.id_user === eu.id_user ? "Você" : m.autor.nome;
        const visto = m.autor.id_user === eu.id_user && m.lida ? " ✓✓" : "";
        console.log(`[${hora(m.enviada_em)}] ${quem}: ${m.texto}${visto}`);
    }
}

// Tela de uma conversa aberta: mostra as mensagens e deixa escrever várias seguidas
async function tela_conversa(c: conversa, eu: usuario): Promise<void> {
    mostrar_mensagens(c, eu);
    while (!entrada_fechou) {
        const texto = await perguntar("\nMensagem (Enter = atualizar, 0 = voltar): ");
        if (texto === "0") return;
        if (texto !== "") {
            const res = servico.enviar(c.id_conversa, eu, texto);
            if (!res.sucesso) exibir_feedback(res);
        }
        mostrar_mensagens(c, eu);
    }
}

async function menu_chat(eu: usuario): Promise<void> {
    while (!entrada_fechou) {
        servico.conversas_do_usuario(eu);//recarrega do banco pra contar as não lidas
        const nao_lidas = servico.total_nao_lidas(eu);
        console.log("\n==========================================");
        console.log(`   CHAT - ${eu.nome} (${eu.email})`);
        console.log("==========================================");
        console.log(`1. Minhas conversas${nao_lidas > 0 ? ` [${nao_lidas} mensagem(ns) nova(s)]` : ""}`);
        console.log("2. Perguntar ao vendedor sobre um produto");
        console.log("3. Conversar com um usuário pelo email");
        console.log("0. Sair da conta");

        const opcao = await perguntar("\nEscolha uma opção: ");
        switch (opcao) {
            case "1": {
                const c = await escolher_conversa(eu);
                if (c) await tela_conversa(c, eu);
                break;
            }
            case "2": {
                const p = await escolher_produto(eu);
                if (!p) break;
                const res = servico.conversar_com_vendedor(eu, p);
                exibir_feedback(res);
                if (res.dados) await tela_conversa(res.dados, eu);
                break;
            }
            case "3": {
                const email = await perguntar("Email da outra pessoa: ");
                const res = servico.conversar_com_usuario(eu, email);
                exibir_feedback(res);
                if (res.dados) await tela_conversa(res.dados, eu);
                break;
            }
            case "0":
                return;
            default:
                console.log("\nOpção inválida.");
        }
    }
}

async function menu_inicial(): Promise<void> {
    while (!entrada_fechou) {
        console.log("\n==========================================");
        console.log("        UNIFOOD - TESTE DO CHAT           ");
        console.log("==========================================");
        console.log("1. Entrar");
        console.log("2. Cadastrar usuário");
        console.log("3. Criar usuários de exemplo (Ana e Bruno)");
        console.log("0. Sair");

        const opcao = await perguntar("\nEscolha uma opção: ");
        switch (opcao) {
            case "1": {
                const u = await tela_entrar();
                if (u) await menu_chat(u);
                break;
            }
            case "2": {
                const u = await tela_cadastrar();
                if (u) await menu_chat(u);
                break;
            }
            case "3":
                exibir_feedback(servico.criar_exemplos());
                break;
            case "0":
                return;
            default:
                console.log("\nOpção inválida.");
        }
    }
}

menu_inicial().then(() => {
    rl.close();
    console.log("\nAté mais!");
});
