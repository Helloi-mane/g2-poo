/**
 * Tipos do domínio vistos pelo front-end (DTOs).
 * Espelham as classes planejadas na nota "Unifood" (seção 5). Quando o back-end
 * (classes.ts + main.ts) expuser uma API, ela deve devolver estes formatos.
 */
import type {
  CategoriaAlimento,
  CategoriaItem,
  CondicaoItem,
  DiaDaSemana,
  StatusProduto,
  StatusReserva,
  TipoProduto,
} from "./enums";

export type Id = string;

/** "HH:MM" (24h) */
export type HoraMinuto = string;

export interface PontoDeVenda {
  id: Id;
  local: string; // ex.: "Bloco B — hall"
  dias: DiaDaSemana[];
  horaInicio: HoraMinuto;
  horaFim: HoraMinuto;
}

export interface PerfilVendedor {
  nomeLoja: string;
  bio?: string;
  capaUrl?: string;
  pontosDeVenda: PontoDeVenda[];
  avaliacao: number; // 0..5 (decisão em aberto na nota; exibido só como referência)
  ativadoEm: string; // ISO
}

/** Usuário como os OUTROS o veem — sem e-mail (requisito de privacidade). */
export interface UsuarioPublico {
  id: Id;
  nome: string;
  curso: string;
  campus: string;
  fotoUrl?: string;
  numeroDeVendas: number;
  perfilVendedor?: PerfilVendedor;
}

/** Usuário logado (inclui dados privados). */
export interface Usuario extends UsuarioPublico {
  email: string;
  telefone?: string;
  emailVerificado: boolean;
  numeroDeCompras: number;
}

interface ProdutoBase {
  id: Id;
  titulo: string;
  descricao: string;
  fotoUrl: string;
  preco: number; // em reais
  estoque: number;
  status: StatusProduto;
  vendedorId: Id;
  criadoEm: string; // ISO
  /** Horário de venda do produto (API real). No mock o horário vem dos pontos de venda. */
  horaInicio?: HoraMinuto;
  horaFim?: HoraMinuto;
  /** Onde retirar (API real). No mock o local vem dos pontos de venda. */
  pontoVenda?: string;
}

export interface Alimento extends ProdutoBase {
  tipo: typeof TipoProduto.ALIMENTO;
  categoria: CategoriaAlimento;
  alergenicos?: string[];
  feitoNoDia: boolean;
  validade?: string; // ISO (quando não é feito no dia)
}

export interface Item extends ProdutoBase {
  tipo: typeof TipoProduto.ITEM;
  categoria: CategoriaItem;
  condicao: CondicaoItem;
}

export type Produto = Alimento | Item;

/** Produto já com o vendedor resolvido (o que as telas consomem). */
export type ProdutoComVendedor = Produto & { vendedor: UsuarioPublico };

export interface Reserva {
  id: Id;
  produtoId: Id;
  clienteId: Id;
  vendedorId: Id;
  quantidade: number;
  precoUnitario: number;
  pontoDeRetiradaId: Id;
  horario: string; // ISO — dia/hora desejados para retirada
  observacao?: string;
  status: StatusReserva;
  criadaEm: string; // ISO
  expiraEm: string; // ISO — só faz sentido enquanto PENDENTE
  atualizadaEm: string; // ISO
  canceladaPor?: "CLIENTE" | "VENDEDOR";
  /** Confirmação dupla (Eduardo): a venda só conclui quando os dois confirmam. */
  confirmadaPeloVendedor?: boolean;
  confirmadaPeloCliente?: boolean;
}

export interface ReservaDetalhada extends Reserva {
  produto: Produto;
  cliente: UsuarioPublico;
  vendedor: UsuarioPublico;
  pontoDeRetirada: PontoDeVenda;
  conversaId?: Id;
}

export interface Mensagem {
  id: Id;
  autorId: Id;
  texto: string;
  enviadaEm: string; // ISO
  lida: boolean;
}

export type ContextoConversa =
  | { tipo: "PRODUTO"; produtoId: Id }
  | { tipo: "RESERVA"; reservaId: Id };

export interface Conversa {
  id: Id;
  participantes: [Id, Id];
  contexto?: ContextoConversa;
  mensagens: Mensagem[];
  atualizadaEm: string;
}

export interface ResumoConversa {
  id: Id;
  outro: UsuarioPublico;
  ultimaMensagem?: Mensagem;
  naoLidas: number;
  atualizadaEm: string;
  contexto?: { tipo: "PRODUTO"; produto: Produto } | { tipo: "RESERVA"; reserva: ReservaDetalhada };
}

export interface ConversaDetalhada extends Omit<ResumoConversa, "ultimaMensagem" | "naoLidas"> {
  mensagens: Mensagem[];
}

// ---------- Entradas (comandos) ----------

export interface DadosCadastro {
  nome: string;
  email: string;
  senha: string;
  curso: string;
  campus: string;
  fotoUrl?: string;
}

export interface DadosEdicaoPerfil {
  nome: string;
  curso: string;
  campus: string;
  telefone?: string;
  fotoUrl?: string;
}

export type DadosProduto =
  | Omit<Alimento, "id" | "status" | "vendedorId" | "criadoEm">
  | Omit<Item, "id" | "status" | "vendedorId" | "criadoEm">;

export interface DadosReserva {
  produtoId: Id;
  quantidade: number;
  pontoDeRetiradaId: Id;
  horario: string;
  observacao?: string;
}

export interface FiltrosBusca {
  texto?: string;
  tipo?: TipoProduto;
  categorias?: string[];
  precoMin?: number;
  precoMax?: number;
  vendedorId?: Id;
  disponivelAgora?: boolean;
  ordenarPor?: "RELEVANCIA" | "MENOR_PRECO" | "MAIOR_PRECO" | "RECENTES";
}

/** Relatório de clientes do vendedor (classe relatorioClientes da Ellen, na API). */
export interface ClienteDoRelatorio {
  id: Id;
  nome: string;
  fotoUrl?: string;
  pedidos: number;
  valorTotal: number;
  ultimaCompra: string;
  ticketMedio: number;
  /** 0 a 100: frequência + valor gasto + compra recente */
  score: number;
  produtosPreferidos: { nome: string; quantidade: number }[];
  fiel: boolean;
  inativo: boolean;
}

export interface RelatorioClientes {
  clientes: ClienteDoRelatorio[];
  horariosCompra: { hora: number; quantidade: number }[];
  taxaCancelamento: number;
  produtosVendidosJuntos: { produto1: string; produto2: string; vezes: number }[];
}

export interface ResumoVendedor {
  reservasPendentes: number;
  reservasConfirmadas: number;
  vendidasHoje: number;
  faturamentoHoje: number;
  produtosAtivos: number;
  produtosEsgotados: number;
}
