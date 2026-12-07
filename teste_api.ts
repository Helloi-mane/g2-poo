// testes da API: sobe o main.ts numa pasta temporária (banco vazio) e confere os fluxos principais
// rodar: deno task teste   (a porta 3000 precisa estar livre: pare o "deno task dev" antes)
//
// cada Deno.test abaixo é um grupo; se alguma conferência falhar, o deno mostra qual e o que veio

const API = "http://localhost:3000/api";

//sobe o servidor dentro de uma pasta temporária, assim o unifood.db e as fotos de teste não sujam o projeto
const pasta = await Deno.makeTempDir({ prefix: "unifood-teste-" });
const servidor = new Deno.Command(Deno.execPath(), {
    args: ["run", "--allow-all", new URL("./main.ts", import.meta.url).pathname],
    cwd: pasta,
    stdout: "null",
    stderr: "inherit",
}).spawn();

//espera a API responder (até 10 segundos)
for(let i = 0; i < 50; i++) {
    try {
        const r = await fetch(API + "/saude");
        await r.body?.cancel();
        if(r.ok) break;
    } catch {
        await new Promise((ok) => setTimeout(ok, 200));
    }
}

// ---------- ajudantes ----------

//confere se o valor é o esperado. se não for, o teste para com uma mensagem dizendo o que veio
function confere(descricao: string, esperado: unknown, veio: unknown) {

    if(JSON.stringify(esperado) !== JSON.stringify(veio))
        throw new Error(`${descricao}: esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
}

//um "navegador" de mentira: guarda o cookie da sessão depois do login
class cliente {
    cookie = "";

    async chamar(metodo: string, caminho: string, corpo?: unknown) {

        const r = await fetch(API + caminho, {
            method: metodo,
            headers: { "Content-Type": "application/json", Cookie: this.cookie },
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });

        const set_cookie = r.headers.get("set-cookie");
        if(set_cookie)
            this.cookie = set_cookie.split(";")[0]; //"sessao=abc; HttpOnly..." -> "sessao=abc"

        const texto = await r.text();

        return { status: r.status, dados: texto ? JSON.parse(texto) : undefined };
    }
}

//cadastra e já faz o login
async function novo_usuario(nome: string): Promise<cliente> {

    const c = new cliente();
    const email = nome.toLowerCase() + "@unifesp.br";

    await c.chamar("POST", "/auth/cadastro", { nome: nome, email: email, senha: "12345678", curso: "Computação", campus: "São José dos Campos" });
    await c.chamar("POST", "/auth/entrar", { email: email, senha: "12345678" });

    return c;
}

//uma foto PNG pequena (1x1 pixel) no formato que o app manda
const FOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const BRIGADEIRO = { nome: "Brigadeiro", preco: 3, quantidade: 10, horaInicio: "00:00", horaFim: "23:59", tipo: "DOCE", descricao: "Feito hoje", feitoNoDia: true, foto: FOTO };

const ana = await novo_usuario("Ana"); //vendedora
const bia = await novo_usuario("Bia"); //cliente
const caio = await novo_usuario("Caio"); //alguém de fora

// ---------- testes ----------

Deno.test("cadastro e login", async () => {

    const visitante = new cliente();

    confere("email que não é da unifesp", 400, (await visitante.chamar("POST", "/auth/cadastro", { nome: "X", email: "x@gmail.com", senha: "12345678" })).status);
    confere("senha curta", 400, (await visitante.chamar("POST", "/auth/cadastro", { nome: "X", email: "x@unifesp.br", senha: "123" })).status);
    confere("email repetido", 409, (await visitante.chamar("POST", "/auth/cadastro", { nome: "X", email: "ANA@unifesp.br", senha: "12345678" })).status);
    confere("senha errada", 401, (await visitante.chamar("POST", "/auth/entrar", { email: "ana@unifesp.br", senha: "errada99" })).status);
    confere("sem login", 401, (await visitante.chamar("GET", "/eu")).status);

    const eu = await ana.chamar("GET", "/eu");
    confere("logado", 200, eu.status);
    confere("curso salvo", "Computação", eu.dados.curso);
    confere("não manda a senha", undefined, eu.dados.senha_hash);
});

Deno.test("produtos: criar, buscar, editar e estoque", async () => {

    const criado = await ana.chamar("POST", "/minha-loja/produtos", BRIGADEIRO);
    confere("criar", 201, criado.status);
    confere("foto vira endereço", true, criado.dados.fotoUrl.startsWith("/uploads/"));

    const id = criado.dados.id;
    const foto = await fetch("http://localhost:3000" + criado.dados.fotoUrl);
    await foto.body?.cancel();
    confere("foto é servida", 200, foto.status);

    confere("sem login não cria", 401, (await new cliente().chamar("POST", "/minha-loja/produtos", BRIGADEIRO)).status);
    confere("preço negativo", 400, (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, preco: -1 })).status);
    confere("fim antes do início", 400, (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, horaInicio: "18:00", horaFim: "08:00" })).status);

    confere("aparece no feed", true, (await bia.chamar("GET", "/feed")).dados.some((p: { id: string }) => p.id === id));
    confere("busca por categoria", 1, (await bia.chamar("GET", "/produtos?categorias=doce")).dados.length);
    confere("busca por texto", 1, (await bia.chamar("GET", "/produtos?texto=BRIGA")).dados.length);

    confere("outra pessoa não edita", 403, (await caio.chamar("PUT", "/minha-loja/produtos/" + id, BRIGADEIRO)).status);
    confere("editar", 4, (await ana.chamar("PUT", "/minha-loja/produtos/" + id, { ...BRIGADEIRO, preco: 4 })).dados.preco);
    confere("estoque +5", 15, (await ana.chamar("POST", "/minha-loja/produtos/" + id + "/estoque", { delta: 5 })).dados.quantidade);
    confere("estoque não fica negativo", 400, (await ana.chamar("POST", "/minha-loja/produtos/" + id + "/estoque", { delta: -100 })).status);
});

Deno.test("reservas: reservar, confirmar, pagar e cancelar", async () => {

    const prod = (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Bolo", quantidade: 5 })).dados;

    confere("não reserva o próprio produto", 400, (await ana.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 1 })).status);
    confere("mais que o estoque", 409, (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 50 })).status);

    const r1 = (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 2, horario: "2026-12-07T15:30:00.000Z", observacao: "Passo no intervalo" })).dados;
    confere("reserva pendente", "PENDENTE", r1.status);
    confere("observação", "Passo no intervalo", r1.observacao);
    confere("estoque separado", 3, (await bia.chamar("GET", "/produtos/" + prod.id)).dados.quantidade);

    confere("estranho não vê", 404, (await caio.chamar("GET", "/reservas/" + r1.id)).status);
    confere("cliente não confirma", 403, (await bia.chamar("POST", "/reservas/" + r1.id + "/confirmar")).status);
    confere("vendedora confirma", "CONFIRMADA", (await ana.chamar("POST", "/reservas/" + r1.id + "/confirmar")).dados.status);
    confere("vendedora não confirma pelo cliente", 403, (await ana.chamar("POST", "/reservas/" + r1.id + "/confirmar-recebimento")).status);
    confere("rota antiga de marcar como paga não existe", 404, (await ana.chamar("POST", "/reservas/" + r1.id + "/concluir")).status);
    confere("cliente confirma o recebimento: venda concluída", "CONCLUIDA", (await bia.chamar("POST", "/reservas/" + r1.id + "/confirmar-recebimento")).dados.status);
    confere("não cancela depois de paga", 409, (await bia.chamar("POST", "/reservas/" + r1.id + "/cancelar")).status);

    const r2 = (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 1 })).dados;
    confere("cliente cancela", "CANCELADA", (await bia.chamar("POST", "/reservas/" + r2.id + "/cancelar")).dados.status);
    confere("estoque volta", 3, (await bia.chamar("GET", "/produtos/" + prod.id)).dados.quantidade);

    confere("histórico da cliente", ["CANCELADA", "CONCLUIDA"], (await bia.chamar("GET", "/reservas")).dados.map((r: { status: string }) => r.status));

    const resumo = (await ana.chamar("GET", "/minha-loja/resumo")).dados;
    confere("vendidas hoje", 2, resumo.vendidasHoje);
    confere("faturamento hoje", 6, resumo.faturamentoHoje);

    confere("produto com vendas não é apagado", 409, (await ana.chamar("DELETE", "/minha-loja/produtos/" + prod.id)).status);
});

Deno.test("chat", async () => {

    const prod = (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Coxinha", tipo: "SALGADO" })).dados;

    const conversa = (await bia.chamar("POST", "/conversas", { produtoId: prod.id })).dados;
    confere("abre conversa", "Ana", conversa.outro.nome);
    confere("reaproveita a mesma", conversa.id, (await bia.chamar("POST", "/conversas", { produtoId: prod.id })).dados.id);
    confere("não conversa consigo mesma", 400, (await ana.chamar("POST", "/conversas", { produtoId: prod.id })).status);

    confere("envia", 201, (await bia.chamar("POST", "/conversas/" + conversa.id + "/mensagens", { texto: "Oi! Ainda tem?" })).status);
    confere("mensagem vazia", 400, (await bia.chamar("POST", "/conversas/" + conversa.id + "/mensagens", { texto: "   " })).status);
    confere("estranho não envia", 404, (await caio.chamar("POST", "/conversas/" + conversa.id + "/mensagens", { texto: "oi" })).status);

    confere("vendedora tem 1 não lida", 1, (await ana.chamar("GET", "/conversas/nao-lidas")).dados.total);
    confere("lê a mensagem", "Oi! Ainda tem?", (await ana.chamar("GET", "/conversas/" + conversa.id)).dados.mensagens[0].texto);
    confere("depois de ler", 0, (await ana.chamar("GET", "/conversas/nao-lidas")).dados.total);
});

Deno.test("pausar e local de retirada (serviço da Helo)", async () => {

    const prod = (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Pudim", pontoVenda: "Bloco B" })).dados;
    confere("local de retirada", "Bloco B", prod.pontoVenda);
    confere("sem local vira A combinar", "A combinar", (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Mousse" })).dados.pontoVenda);

    confere("outra pessoa não pausa", 403, (await caio.chamar("POST", "/minha-loja/produtos/" + prod.id + "/pausar")).status);
    confere("pausar", true, (await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/pausar")).dados.pausado);
    confere("pausar de novo", 409, (await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/pausar")).status);

    const busca = (await bia.chamar("GET", "/produtos?texto=pudim")).dados;
    confere("pausado some da busca", 0, busca.length);
    confere("pausado não é reservado", "PRODUTO_PAUSADO", (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 1 })).dados.erro.codigo);
    confere("dono ainda vê", true, (await ana.chamar("GET", "/minha-loja/produtos")).dados.some((p: { id: string }) => p.id === prod.id));
    confere("resumo conta pausados", 1, (await ana.chamar("GET", "/minha-loja/resumo")).dados.produtosPausados);

    confere("reativar", false, (await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/reativar")).dados.pausado);
    confere("volta pra busca", 1, (await bia.chamar("GET", "/produtos?texto=pudim")).dados.length);

    //regra da Helo: não reativa anúncio com estoque zerado
    await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/pausar");
    await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/estoque", { delta: -10 });
    confere("não reativa sem estoque", "REATIVACAO_RECUSADA", (await ana.chamar("POST", "/minha-loja/produtos/" + prod.id + "/reativar")).dados.erro.codigo);
});

Deno.test("rotas da loja usando o serviço da Helo", async () => {

    confere("nome curto (validação da Helo)", 400, (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "X" })).status);

    const prod = (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Torta", quantidade: 4, pontoVenda: "Bloco A" })).dados;
    const editado = (await ana.chamar("PUT", "/minha-loja/produtos/" + prod.id, { ...BRIGADEIRO, nome: "Torta de limão", quantidade: 4, pontoVenda: "Cantina" })).dados;
    confere("editar muda o nome", "Torta de limão", editado.nome);
    confere("editar muda o local", "Cantina", editado.pontoVenda);

    //confirmação dupla do Eduardo, na ordem inversa: cliente confirma primeiro, a venda só conclui quando a vendedora confirma
    const r1 = (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 1 })).dados;
    const so_cliente = (await bia.chamar("POST", "/reservas/" + r1.id + "/confirmar-recebimento")).dados;
    confere("só o cliente confirmou: continua pendente", ["PENDENTE", true, false], [so_cliente.status, so_cliente.confirmadaPeloCliente, so_cliente.confirmadaPeloVendedor]);
    confere("cliente não confirma duas vezes", 409, (await bia.chamar("POST", "/reservas/" + r1.id + "/confirmar-recebimento")).status);
    confere("não cancela depois que o cliente recebeu", "JA_RECEBIDA", (await ana.chamar("POST", "/reservas/" + r1.id + "/cancelar")).dados.erro.codigo);
    confere("vendedora confirma: venda concluída", "CONCLUIDA", (await ana.chamar("POST", "/reservas/" + r1.id + "/confirmar")).dados.status);

    //vendedora cancela uma reserva aceita: o estoque volta
    const r2 = (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 2 })).dados;
    await ana.chamar("POST", "/reservas/" + r2.id + "/confirmar");
    confere("vendedora cancela", "CANCELADA", (await ana.chamar("POST", "/reservas/" + r2.id + "/cancelar")).dados.status);
    confere("estoque volta", 3, (await ana.chamar("GET", "/produtos/" + prod.id)).dados.quantidade);

    //produto novo, sem reservas: pode ser apagado
    const avulso = (await ana.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Pão de mel" })).dados;
    confere("remover", 204, (await ana.chamar("DELETE", "/minha-loja/produtos/" + avulso.id)).status);
    confere("sumiu", 404, (await ana.chamar("GET", "/produtos/" + avulso.id)).status);
});

Deno.test("relatório de clientes (classe da Ellen)", async () => {

    confere("sem login", 401, (await new cliente().chamar("GET", "/minha-loja/relatorio")).status);

    const dani = await novo_usuario("Dani"); //vendedora nova, sem histórico
    confere("sem vendas", 0, (await dani.chamar("GET", "/minha-loja/relatorio")).dados.clientes.length);

    const prod = (await dani.chamar("POST", "/minha-loja/produtos", { ...BRIGADEIRO, nome: "Brownie", preco: 4, quantidade: 20 })).dados;
    for(const qtd of [2, 1, 3]) {
        const r = (await bia.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: qtd })).dados;
        await dani.chamar("POST", "/reservas/" + r.id + "/confirmar");
        await bia.chamar("POST", "/reservas/" + r.id + "/confirmar-recebimento");
    }
    const c = (await caio.chamar("POST", "/reservas", { produtoId: prod.id, quantidade: 1 })).dados;
    await caio.chamar("POST", "/reservas/" + c.id + "/cancelar");

    const rel = (await dani.chamar("GET", "/minha-loja/relatorio")).dados;
    confere("1 cliente comprou", ["Bia"], rel.clientes.map((x: { nome: string }) => x.nome));
    confere("valor total", 24, rel.clientes[0].valorTotal);
    confere("pedidos", 3, rel.clientes[0].pedidos);
    confere("ticket médio", 8, rel.clientes[0].ticketMedio);
    confere("fiel com 3 pedidos", [rel.clientes[0].id], rel.clientesFieis);
    confere("produtos preferidos", [{ nome: "Brownie", quantidade: 6 }], rel.clientes[0].produtosPreferidos);
    confere("taxa de cancelamento", 25, rel.taxaCancelamento);
    confere("não vaza email", undefined, rel.clientes[0].email);
});

Deno.test("erros em JSON", async () => {

    confere("rota que não existe", "ROTA_INEXISTENTE", (await bia.chamar("GET", "/nada")).dados.erro.codigo);

    const r = await fetch(API + "/auth/entrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{oops" });
    confere("JSON mal escrito", "JSON_INVALIDO", (await r.json()).erro.codigo);
});

//quando todos os testes acabam: desliga o servidor e apaga a pasta temporária
globalThis.addEventListener("unload", () => {
    servidor.kill();
    Deno.removeSync(pasta, { recursive: true });
});
