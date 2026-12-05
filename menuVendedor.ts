// Menu do vendedor no terminal (Helo). Rodar: deno task vendedor
// Usa o mesmo banco da API (unifood.db): o que for feito aqui aparece no app e vice-versa.
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import {
  usuario,
  horario,
  comida,
  sqliteBanco,
  sqliteUsuarioRepositorio,
  sqliteProdutosRepositorio,
  sqliteTransacaoRepositorio,
  carregar_mercado,
  salvar_mercado_sqlite
} from "./classes.ts";
import { VendedorService, type ResultadoOperacao } from "./vendedorservice.ts";

const rl = createInterface({ input, output });

// Carrega o mercado do banco e salva de volta a cada alteração (gancho aoAlterarEstado do VendedorService)
const banco = new sqliteBanco("unifood.db");
const repoUsuarios = new sqliteUsuarioRepositorio(banco);
const repoProdutos = new sqliteProdutosRepositorio(banco);
const repoTransacoes = new sqliteTransacaoRepositorio(banco);
const estadoMercado = carregar_mercado(repoUsuarios, repoProdutos, repoTransacoes);

const service = new VendedorService(estadoMercado, () =>
  salvar_mercado_sqlite(estadoMercado, banco, repoUsuarios, repoProdutos, repoTransacoes)
);

// Login com uma conta já cadastrada (pelo app ou pela API)
async function entrar(): Promise<usuario | undefined> {
  const email = (await rl.question("Email: ")).trim().toLowerCase();
  const senha = await rl.question("Senha: ");
  const u = estadoMercado.usuarios.find(x => x.email === email);
  if (!u || !u.verificar_senha(senha)) return undefined;
  return u;
}

const logado = await entrar();
if (!logado) {
  console.log("\nEmail ou senha incorretos.");
  rl.close();
  Deno.exit(1);
}
const vendedorLogado: usuario = logado;
console.log(`\nOlá, ${vendedorLogado.nome}!`);

// Helper visual para padronizar o feedback no terminal
function exibirFeedback(res: ResultadoOperacao<unknown>) {
  console.log(res.sucesso ? `\n${res.mensagem}` : `\n ${res.mensagem}`);
}

function listarMeusProdutos() {
  const meus = service.listarMeusProdutos(vendedorLogado.id_user);
  console.log("\n--- SEUS PRODUTOS CADASTRADOS ---");
  if (meus.length === 0) {
    console.log("Nenhum produto cadastrado.");
    return [];
  }
  meus.forEach((p, idx) => {
    const status = p.pausado ? "[PAUSADO]" : "[ATIVO]";
    const tipoInfo = p instanceof comida ? ` | Tipo: ${p.tipo}` : "";
    console.log(
      `${idx + 1}. ${p.nome} ${status} - R$ ${p.preco.toFixed(2)} | Estoque: ${p.quantidade} | Horário: ${p.horario_inicio.horas}h às ${p.horario_final.horas}h | Local: ${p.ponto_venda}${tipoInfo}`
    );
  });
  return meus;
}

async function escolherProduto() {
  const meus = listarMeusProdutos();
  if (meus.length === 0) return null;
  const resp = await rl.question("\nDigite o número do produto (ou 0 para voltar): ");
  const indice = Number(resp) - 1;
  if (indice < 0 || indice >= meus.length) return null;
  return meus[indice];
}

function listarReservas() {
  const reservas = service.listarReservasRecebidas(vendedorLogado.id_user);
  console.log("\n--- RESERVAS RECEBIDAS ---");
  if (reservas.length === 0) {
    console.log("Nenhuma reserva pendente ou em andamento.");
    return [];
  }
  reservas.forEach((t, idx) => {
    const status = t.confirmacao_vendedor ? "Aceita (Aguardando Retirada)" : "Pendente de Aprovação";
    console.log(
      `${idx + 1}. Produto: ${t.produto.nome} (${t.quantidade}x) | Comprador: ${t.comprador.nome} | Local: ${t.produto.ponto_venda} | Status: ${status}`
    );
  });
  return reservas;
}

async function escolherReserva() {
  const reservas = listarReservas();
  if (reservas.length === 0) return null;
  const resp = await rl.question("\nDigite o número da reserva (ou 0 para voltar): ");
  const indice = Number(resp) - 1;
  if (indice < 0 || indice >= reservas.length) return null;
  return reservas[indice];
}

async function menuPrincipal() {
  let rodando = true;

  while (rodando) {
    console.log("\n==========================================");
    console.log("   MARKETPLACE UNIVERSITÁRIO - VENDEDOR   ");
    console.log("==========================================");
    console.log("1. Cadastrar novo produto");
    console.log("2. Listar meus produtos");
    console.log("3. Editar produto");
    console.log("4. Pausar / Reativar produto");
    console.log("5. Remover produto");
    console.log("6. Controlar estoque");
    console.log("7. Definir / Alterar ponto de venda");
    console.log("8. Ver reservas recebidas");
    console.log("9. Aceitar reserva");
    console.log("10. Recusar / Cancelar reserva");
    console.log("11. Marcar reserva como retirada");
    console.log("12. Resumo do painel (Dashboard)");
    console.log("0. Sair");

    const opcao = await rl.question("\nEscolha uma opção: ");

    switch (opcao.trim()) {
      case "1": {
        const nome = await rl.question("Nome do produto: ");
        const preco = Number(await rl.question("Preço (ex: 12.50): "));
        const qtd = Number(await rl.question("Quantidade em estoque: "));
        const hIni = Number(await rl.question("Hora início disponibilidade (0-23): "));
        const hFim = Number(await rl.question("Hora fim disponibilidade (0-23): "));
        const ehComida = (await rl.question("É comida? (s/n): ")).toLowerCase() === "s";
        const tipo = ehComida ? await rl.question("Tipo de comida (ex: Doce, Salgado): ") : undefined;
        const local = await rl.question("Ponto de venda no campus: ");

        const res = service.cadastrarProduto(vendedorLogado.id_user, {
          nome,
          preco,
          quantidade: qtd,
          horario_inicio: new horario(hIni, 0),
          horario_final: new horario(hFim, 0),
          ponto_venda: local,
          tipo
        });
        exibirFeedback(res);
        break;
      }

      case "2": {
        listarMeusProdutos();
        break;
      }

      case "3": {
        const prod = await escolherProduto();
        if (!prod) break;
        const novoNome = await rl.question(`Novo nome (${prod.nome}): `);
        const novoPrecoStr = await rl.question(`Novo preço (${prod.preco}): `);
        const novoTipo = prod instanceof comida
          ? await rl.question(`Novo tipo (${prod.tipo}): `)
          : undefined;

        const res = service.editarProduto(vendedorLogado.id_user, prod.id_produto, {
          nome: novoNome.trim() || undefined,
          preco: novoPrecoStr.trim() ? Number(novoPrecoStr) : undefined,
          tipo: novoTipo?.trim() || undefined
        });
        exibirFeedback(res);
        break;
      }

      case "4": {
        const prod = await escolherProduto();
        if (!prod) break;
        exibirFeedback(service.alternarPausa(vendedorLogado.id_user, prod.id_produto));
        break;
      }

      case "5": {
        const prod = await escolherProduto();
        if (!prod) break;
        exibirFeedback(service.removerProduto(vendedorLogado.id_user, prod.id_produto));
        break;
      }

      case "6": {
        const prod = await escolherProduto();
        if (!prod) break;
        const novaQtd = Number(await rl.question(`Nova quantidade em estoque (atual: ${prod.quantidade}): `));
        exibirFeedback(service.atualizarEstoque(vendedorLogado.id_user, prod.id_produto, novaQtd));
        break;
      }

      case "7": {
        const prod = await escolherProduto();
        if (!prod) break;
        const local = await rl.question(`Novo ponto de venda no campus (atual: ${prod.ponto_venda}): `);
        exibirFeedback(service.definirPontoVenda(vendedorLogado.id_user, prod.id_produto, local));
        break;
      }

      case "8": {
        listarReservas();
        break;
      }

      case "9": {
        const res = await escolherReserva();
        if (!res) break;
        exibirFeedback(service.aceitarReserva(vendedorLogado.id_user, res.id_transaction));
        break;
      }

      case "10": {
        const res = await escolherReserva();
        if (!res) break;
        exibirFeedback(service.recusarOuCancelarReserva(vendedorLogado.id_user, res.id_transaction));
        break;
      }

      case "11": {
        const res = await escolherReserva();
        if (!res) break;
        exibirFeedback(service.marcarComoRetirada(vendedorLogado.id_user, res.id_transaction));
        break;
      }

      case "12": {
        const res = service.obterResumoDashboard(vendedorLogado.id_user);
        if (res.sucesso && res.dados) {
          console.log("\n--- RESUMO DO VENDEDOR ---");
          console.log(`Total de anúncios: ${res.dados.totalProdutos}`);
          console.log(`Ativos: ${res.dados.produtosAtivos} | Pausados: ${res.dados.produtosPausados}`);
          console.log(`Reservas pendentes: ${res.dados.reservasPendentes} | Aceitas: ${res.dados.reservasAceitas}`);
          console.log(`Vendas concluídas: ${res.dados.vendasConcluidas}`);
        }
        break;
      }

      case "0": {
        rodando = false;
        console.log("Saindo do sistema...");
        break;
      }

      default:
        console.log("Opção inválida.");
    }
  }

  rl.close();
}

await menuPrincipal();