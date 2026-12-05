// =========================
// Relatório de clientes do vendedor
// =========================
// Usa o histórico de vendas do vendedor (usuario.historico_transacoes), que fica salvo no unifood.db
// junto com o status, o pedido, as datas e o preço de cada reserva.

import type { usuario, transacao } from "./classes.ts";

interface resumoCliente {
    cliente: usuario;
    compras: transacao[];
    valorTotal: number;
    ultimaCompra: number;
}

class relatorioClientes {
    constructor(private readonly vendedor: usuario) {}

    private comprasConcluidas(): transacao[] {
        return this.vendedor.historico_transacoes.filter(
            t => t.status === "concluida"
        );
    }

    private valorTransacao(t: transacao): number {
        // preço guardado na hora da reserva: se o vendedor mudar o preço depois, o relatório não muda
        return t.preco_unitario * t.quantidade;
    }

    private resumoClientes(): resumoCliente[] {
        const compras = this.comprasConcluidas();
        const resultado: resumoCliente[] = [];

        for (const t of compras) {
            let cliente = resultado.find(
                x => x.cliente.id_user === t.comprador.id_user
            );

            if (!cliente) {
                cliente = {
                    cliente: t.comprador,
                    compras: [],
                    valorTotal: 0,
                    ultimaCompra: 0
                };
                resultado.push(cliente);
            }

            cliente.compras.push(t);
            cliente.valorTotal += this.valorTransacao(t);
            cliente.ultimaCompra = Math.max(
                cliente.ultimaCompra,
                t.data_finalizacao ?? t.data_criacao
            );
        }

        return resultado;
    }

    // Clientes que geraram mais dinheiro em vendas
    topClientes(): resumoCliente[] {
        return this.resumoClientes().sort(
            (a, b) => b.valorTotal - a.valorTotal
        );
    }

    // Conta pedidos diferentes, pois um pedido pode ter vários produtos
    private quantidadePedidos(compras: transacao[]): number {
        return new Set(compras.map(t => t.id_pedido)).size;
    }

    // Fiel -> quem fez pelo menos 3 pedidos
    clientesFieis(): resumoCliente[] {
        return this.resumoClientes()
            .filter(c => this.quantidadePedidos(c.compras) >= 3)
            .sort((a, b) => this.quantidadePedidos(b.compras) - this.quantidadePedidos(a.compras));
    }

    ticketMedio(idCliente: string): number {
        const cliente = this.resumoClientes().find(
            c => c.cliente.id_user === idCliente
        );

        if (!cliente || cliente.compras.length === 0) return 0;
        return cliente.valorTotal / this.quantidadePedidos(cliente.compras);
    }

    produtosPreferidos(idCliente: string): { nome: string; quantidade: number }[] {
        const compras = this.comprasConcluidas().filter(
            t => t.comprador.id_user === idCliente
        );
        const produtos: { nome: string; quantidade: number }[] = [];

        for (const t of compras) {
            let p = produtos.find(x => x.nome === t.produto.nome);

            if (!p) {
                p = { nome: t.produto.nome, quantidade: 0 };
                produtos.push(p);
            }

            p.quantidade += t.quantidade;
        }

        return produtos.sort((a, b) => b.quantidade - a.quantidade);
    }

    horariosCompra(): { hora: number; quantidade: number }[] {
        const horarios: { hora: number; quantidade: number }[] = [];

        const pedidos: { [id: string]: transacao } = {};

        for (const t of this.comprasConcluidas()) {
            if (!pedidos[t.id_pedido]) pedidos[t.id_pedido] = t;
        }

        for (const t of Object.values(pedidos)) {
            const hora = new Date(t.data_criacao).getHours();
            let h = horarios.find(x => x.hora === hora);

            if (!h) {
                h = { hora, quantidade: 0 };
                horarios.push(h);
            }

            h.quantidade++;
        }

        return horarios.sort((a, b) => b.quantidade - a.quantidade);
    }

    clientesInativos(diasSemComprar: number = 30): resumoCliente[] {
        const limite = diasSemComprar * 24 * 60 * 60 * 1000;
        return this.resumoClientes().filter(
            c => Date.now() - c.ultimaCompra >= limite
        );
    }

    taxaCancelamento(): number {
        const historico = this.vendedor.historico_transacoes;
        const canceladas = historico.filter(t => t.status === "cancelada").length;
        const concluidas = historico.filter(t => t.status === "concluida").length;
        const total = canceladas + concluidas;

        if (total === 0) return 0;
        return (canceladas / total) * 100;
    }

    valorPorCliente(): { nome: string; valor: number }[] {
        return this.resumoClientes().map(c => ({
            nome: c.cliente.nome,
            valor: c.valorTotal
        })).sort((a, b) => b.valor - a.valor);
    }

    scoreCliente(idCliente: string): number {
        const cliente = this.resumoClientes().find(
            c => c.cliente.id_user === idCliente
        );

        if (!cliente) return 0;

        const frequencia = Math.min(this.quantidadePedidos(cliente.compras) * 10, 50);
        const valor = Math.min(cliente.valorTotal / 20, 30);
        const dias = (Date.now() - cliente.ultimaCompra) / (1000 * 60 * 60 * 24);

        let recencia = 0;
        if (dias <= 30) recencia = 20;
        else if (dias <= 60) recencia = 10;

        return Math.min(100, Math.round(frequencia + valor + recencia));
    }

    // Conta pares de produtos que aparecem no mesmo id_pedido.
    produtosVendidosJuntos(): { produto1: string; produto2: string; vezes: number }[] {
        const pedidos: { [id: string]: transacao[] } = {};

        for (const t of this.comprasConcluidas()) {
            if (!pedidos[t.id_pedido]) pedidos[t.id_pedido] = [];
            pedidos[t.id_pedido].push(t);
        }

        const pares: { produto1: string; produto2: string; vezes: number }[] = [];

        for (const pedido of Object.values(pedidos)) {
            // sort() deixa os nomes sempre na mesma ordem, senão "A + B" e "B + A" contariam como pares diferentes
            const nomes = [...new Set(pedido.map(t => t.produto.nome))].sort();

            for (let i = 0; i < nomes.length; i++) {
                for (let j = i + 1; j < nomes.length; j++) {
                    let par = pares.find(
                        p => p.produto1 === nomes[i] && p.produto2 === nomes[j]
                    );

                    if (!par) {
                        par = {
                            produto1: nomes[i],
                            produto2: nomes[j],
                            vezes: 0
                        };
                        pares.push(par);
                    }

                    par.vezes++;
                }
            }
        }

        return pares.sort((a, b) => b.vezes - a.vezes);
    }

    // Imprimir relatório no terminal
    
    exibirRelatorio(): void {
        console.log("\n========== RELATÓRIO DE CLIENTES ==========");

        console.log("\nTOP CLIENTES:");
        for (const c of this.topClientes().slice(0, 5)) {
            console.log(`${c.cliente.nome}: R$ ${c.valorTotal.toFixed(2)}`);
        }

        console.log("\nCLIENTES FIÉIS:");
        for (const c of this.clientesFieis()) {
            console.log(`${c.cliente.nome}: ${this.quantidadePedidos(c.compras)} compras`);
        }

        console.log("\nVALOR TOTAL POR CLIENTE:");
        for (const c of this.valorPorCliente()) {
            console.log(`${c.nome}: R$ ${c.valor.toFixed(2)}`);
        }

        console.log("\nCLIENTES INATIVOS:");
        for (const c of this.clientesInativos()) {
            console.log(
                `${c.cliente.nome}: última compra em ${new Date(c.ultimaCompra).toLocaleDateString("pt-BR")}`
            );
        }

        console.log("\nHORÁRIOS DE COMPRA:");
        for (const h of this.horariosCompra()) {
            console.log(`${h.hora}h: ${h.quantidade} compras`);
        }

        console.log(`\nTAXA DE CANCELAMENTO: ${this.taxaCancelamento().toFixed(2)}%`);

        console.log("\nPRODUTOS VENDIDOS JUNTOS:");
        for (const p of this.produtosVendidosJuntos()) {
            console.log(`${p.produto1} + ${p.produto2}: ${p.vezes} vezes`);
        }

        console.log("\n===========================================\n");
    }
}

export { relatorioClientes };
export type { resumoCliente };
