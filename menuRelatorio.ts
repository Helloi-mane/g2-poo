import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output, argv } from "node:process";
import crypto from "node:crypto";
import {
    carregar_mercado, horario, sqliteBanco, sqliteUsuarioRepositorio,
    sqliteProdutosRepositorio, sqliteTransacaoRepositorio, usuario, type mercado
} from "./classes.ts";
import { relatorioClientes, type resumoCliente } from "./relatorio.ts";

// =========================
// Menu no terminal para ver o relatório de clientes
// =========================
// deno task relatorio          -> entra com email e senha de um vendedor do unifood.db (o mesmo banco da API)
// deno task relatorio:exemplo  -> monta dados de exemplo só na memória (não mexe no banco) e mostra o relatório
// O menu só lê o banco: não salva nada.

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

async function perguntar(texto: string): Promise<string> {
    output.write(texto);
    const linha = linhas.shift() ?? (entrada_fechou
        ? undefined
        : await new Promise<string | undefined>(resolver => { esperando = resolver; }));
    if (linha === undefined) return "0";//se o terminal fechou (Ctrl+D), sai do menu
    return linha.trim();
}

function carregar_do_banco(): mercado {
    const banco = new sqliteBanco("unifood.db");
    return carregar_mercado(
        new sqliteUsuarioRepositorio(banco),
        new sqliteProdutosRepositorio(banco),
        new sqliteTransacaoRepositorio(banco)
    );
}

async function entrar(m: mercado): Promise<usuario | undefined> {
    const email = (await perguntar("Email: ")).toLowerCase();
    const senha = await perguntar("Senha: ");
    const u = m.usuarios.find(x => x.email === email);
    if (!u || !u.verificar_senha(senha)) {
        console.log("\n[erro] Email ou senha incorretos.");
        return undefined;
    }
    return u;
}

// Mostra os clientes numerados e devolve o escolhido
async function escolher_cliente(rel: relatorioClientes): Promise<resumoCliente | undefined> {
    const clientes = rel.topClientes();
    if (clientes.length === 0) {
        console.log("\nVocê ainda não tem vendas concluídas.");
        return undefined;
    }
    console.log("");
    clientes.forEach((c, i) => console.log(`${i + 1}. ${c.cliente.nome}`));
    const n = Number(await perguntar("Número do cliente: "));
    const escolhido = clientes[n - 1];
    if (!Number.isInteger(n) || !escolhido) {
        console.log("\n[erro] Cliente inválido.");
        return undefined;
    }
    return escolhido;
}

async function menu(vendedor: usuario): Promise<void> {
    const rel = new relatorioClientes(vendedor);
    console.log(`\nOlá, ${vendedor.nome}!`);

    while (true) {
        console.log("\n--- Relatório de clientes ---");
        console.log("1. Ver relatório completo");
        console.log("2. Detalhes de um cliente (score, ticket médio, produtos preferidos)");
        console.log("0. Sair");
        const opcao = await perguntar("Opção: ");

        if (opcao === "0") return;

        if (opcao === "1") {
            rel.exibirRelatorio();
        } else if (opcao === "2") {
            const c = await escolher_cliente(rel);
            if (!c) continue;
            const id = c.cliente.id_user;
            console.log(`\n${c.cliente.nome}`);
            console.log(`Score: ${rel.scoreCliente(id)}/100`);
            console.log(`Ticket médio por pedido: R$ ${rel.ticketMedio(id).toFixed(2)}`);
            console.log("Produtos preferidos:");
            for (const p of rel.produtosPreferidos(id)) {
                console.log(`  ${p.nome}: ${p.quantidade} unidade(s)`);
            }
        } else {
            console.log("\n[erro] Opção inválida.");
        }
    }
}

// Dados só na memória para testar/apresentar o relatório sem precisar de reservas reais
function mercado_exemplo(): { m: mercado; vendedor: usuario } {
    const vendedor = usuario.cadastrar("Vendedora Exemplo", "vendedora@unifesp.br", "11999990000", "senha1234");
    const ana = usuario.cadastrar("Ana", "ana@unifesp.br", "11999990001", "senha1234");
    const bruno = usuario.cadastrar("Bruno", "bruno@unifesp.br", "11999990002", "senha1234");
    const carla = usuario.cadastrar("Carla", "carla@unifesp.br", "11999990003", "senha1234");

    const brigadeiro = vendedor.criar_produto("Brigadeiro", 3, 100, new horario(10, 0), new horario(14, 0), "doce");
    const coxinha = vendedor.criar_produto("Coxinha", 6, 100, new horario(10, 0), new horario(14, 0), "salgado");
    const apostila = vendedor.criar_produto("Apostila de Cálculo", 20, 1, new horario(8, 0), new horario(18, 0));

    // reserva e os dois confirmam -> concluída
    const comprar = (cliente: usuario, itens: [typeof brigadeiro, number][]) => {
        const pedido = crypto.randomUUID();//mesmo pedido para todos os itens da compra
        for (const [p, qtd] of itens) cliente.reserva(p, qtd, pedido);
        for (const t of [...cliente.transacoes_cliente]) {
            cliente.confirmar_compra(t);
            vendedor.confirmar_venda(t);
        }
    };

    comprar(ana, [[brigadeiro, 4], [coxinha, 2]]);
    comprar(ana, [[brigadeiro, 2]]);
    comprar(ana, [[coxinha, 3], [brigadeiro, 1]]);
    comprar(bruno, [[apostila, 1]]);
    comprar(carla, [[coxinha, 1], [brigadeiro, 2]]);

    // uma reserva cancelada para aparecer na taxa de cancelamento
    bruno.reserva(coxinha, 2);
    bruno.cancelar_reserva(bruno.transacoes_cliente[0]);

    return { m: { usuarios: [vendedor, ana, bruno, carla], produtos: [brigadeiro, coxinha, apostila] }, vendedor };
}

async function principal(): Promise<void> {
    if (argv.includes("--exemplo")) {
        const { vendedor } = mercado_exemplo();
        await menu(vendedor);
    } else {
        const m = carregar_do_banco();
        const vendedor = await entrar(m);
        if (vendedor) await menu(vendedor);
    }
    rl.close();
}

principal();
