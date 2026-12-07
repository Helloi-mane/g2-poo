/**
 * Contratos da camada de serviços (seção 5 — "Camadas").
 * As telas só conhecem estas interfaces. Hoje a implementação é o mock em memória
 * (src/mock); quando o main.ts expuser a API HTTP, basta implementar `servicos/http`.
 */
import type {
  ConversaDetalhada,
  DadosCadastro,
  DadosEdicaoPerfil,
  DadosProduto,
  DadosReserva,
  FiltrosBusca,
  Id,
  PontoDeVenda,
  ProdutoComVendedor,
  ReservaDetalhada,
  ResumoConversa,
  RelatorioClientes,
  ResumoVendedor,
  Usuario,
  UsuarioPublico,
} from "../dominio/tipos";
import type { Produto } from "../dominio/tipos";

export interface AutenticacaoService {
  usuarioAtual(): Promise<Usuario | null>;
  entrar(email: string, senha: string): Promise<Usuario>;
  /** Cria a conta e envia o código. Devolve o e-mail normalizado. */
  cadastrar(dados: DadosCadastro): Promise<{ email: string }>;
  verificarEmail(email: string, codigo: string): Promise<Usuario>;
  reenviarCodigo(email: string): Promise<void>;
  sair(): Promise<void>;
  editarPerfil(dados: DadosEdicaoPerfil): Promise<Usuario>;
  ativarPerfilVendedor(nomeLoja: string, bio?: string): Promise<Usuario>;
}

export interface ProdutoService {
  obter(id: Id): Promise<ProdutoComVendedor>;
  doVendedor(vendedorId: Id): Promise<Produto[]>;
  meus(): Promise<Produto[]>;
  criar(dados: DadosProduto): Promise<Produto>;
  editar(id: Id, dados: DadosProduto): Promise<Produto>;
  pausar(id: Id): Promise<Produto>;
  reativar(id: Id): Promise<Produto>;
  remover(id: Id): Promise<void>;
  ajustarEstoque(id: Id, delta: number): Promise<Produto>;
}

export interface BuscaService {
  buscar(filtros: FiltrosBusca): Promise<ProdutoComVendedor[]>;
  vendedoresAtivosAgora(): Promise<UsuarioPublico[]>;
  vendedor(id: Id): Promise<UsuarioPublico>;
}

export interface ReservaService {
  minhas(): Promise<ReservaDetalhada[]>;
  recebidas(): Promise<ReservaDetalhada[]>;
  obter(id: Id): Promise<ReservaDetalhada>;
  reservar(dados: DadosReserva): Promise<ReservaDetalhada>;
  confirmar(id: Id): Promise<ReservaDetalhada>;
  recusar(id: Id): Promise<ReservaDetalhada>;
  cancelar(id: Id): Promise<ReservaDetalhada>;
  /** O comprador confirma que recebeu e pagou. Com a confirmação do vendedor, a venda é concluída. */
  confirmarRecebimento(id: Id): Promise<ReservaDetalhada>;
}

export interface ChatService {
  listar(): Promise<ResumoConversa[]>;
  obter(id: Id): Promise<ConversaDetalhada>;
  /** Abre (ou reaproveita) conversa com outro usuário, opcionalmente ligada a um produto/reserva. */
  abrir(outroId: Id, contexto?: { produtoId?: Id; reservaId?: Id }): Promise<Id>;
  enviar(conversaId: Id, texto: string): Promise<void>;
  marcarComoLidas(conversaId: Id): Promise<void>;
  totalNaoLidas(): Promise<number>;
}

export interface VendedorService {
  resumo(): Promise<ResumoVendedor>;
  relatorio(): Promise<RelatorioClientes>;
  pontos(): Promise<PontoDeVenda[]>;
  salvarPonto(ponto: Omit<PontoDeVenda, "id"> & { id?: Id }): Promise<PontoDeVenda>;
  removerPonto(id: Id): Promise<void>;
  editarLoja(dados: { nomeLoja: string; bio?: string; capaUrl?: string }): Promise<void>;
}

export interface Servicos {
  auth: AutenticacaoService;
  produtos: ProdutoService;
  busca: BuscaService;
  reservas: ReservaService;
  chat: ChatService;
  vendedor: VendedorService;
}
