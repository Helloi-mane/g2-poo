/**
 * Esqueleto da implementação HTTP — será preenchido quando o main.ts expuser a API.
 * A especificação completa (40 rotas, formatos, erros e regras) está em
 * projeto/docs/Unifood-API-backend.pdf. Resumo:
 *
 *  Auth      POST /api/auth/cadastro | /verificar | /reenviar | /entrar | /sair
 *            GET /api/eu · PATCH /api/eu · POST /api/eu/vendedor
 *  Catálogo  GET /api/produtos?texto&tipo&categorias&precoMin&precoMax&vendedorId&disponivelAgora&ordenarPor
 *            GET /api/produtos/:id · GET /api/vendedores/ativos · GET /api/vendedores/:id · GET /api/vendedores/:id/produtos
 *  Loja      GET /api/minha-loja/resumo · PATCH /api/minha-loja
 *            GET|POST /api/minha-loja/produtos · PUT|DELETE /api/minha-loja/produtos/:id
 *            POST /api/minha-loja/produtos/:id/pausar | /reativar | /estoque { delta }
 *            GET|POST /api/minha-loja/pontos · PUT|DELETE /api/minha-loja/pontos/:id
 *            GET /api/minha-loja/reservas
 *  Reservas  GET|POST /api/reservas · GET /api/reservas/:id · POST /api/reservas/:id/confirmar|recusar|cancelar|concluir
 *  Chat      GET|POST /api/conversas · GET /api/conversas/nao-lidas → { total } · GET /api/conversas/:id
 *            POST /api/conversas/:id/mensagens { texto } · POST /api/conversas/:id/lidas
 *
 *  Erros: status HTTP + { "erro": { "codigo": "...", "mensagem": "..." } } → converter em ErroDominio(mensagem, codigo).
 *  Sessão: cookie HttpOnly — usar fetch(..., { credentials: "include" }); 401 em GET /api/eu = não logado (null).
 */
import type { Servicos } from "../contratos";

export function criarServicosHttp(_baseUrl: string): Servicos {
  throw new Error("API HTTP ainda não implementada — use VITE_USAR_MOCK=true.");
}
