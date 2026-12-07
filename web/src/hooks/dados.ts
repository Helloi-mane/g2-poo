/**
 * Hooks de dados (React Query). As telas usam só estes hooks — nunca chamam a API direto.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mensagemDeErro } from "../dominio/erros";
import type { FiltrosBusca, Id } from "../dominio/tipos";
import { api } from "../servicos";
import { avisar } from "../utils/avisos";

export const chaves = {
  sessao: ["sessao"] as const,
  busca: (f: FiltrosBusca) => ["busca", f] as const,
  produto: (id: Id) => ["produto", id] as const,
  loja: (id: Id) => ["loja", id] as const,
  produtosLoja: (id: Id) => ["loja", id, "produtos"] as const,
  ativosAgora: ["vendedores-ativos"] as const,
  minhasReservas: ["reservas", "minhas"] as const,
  recebidas: ["reservas", "recebidas"] as const,
  reserva: (id: Id) => ["reservas", id] as const,
  conversas: ["conversas"] as const,
  conversa: (id: Id) => ["conversas", id] as const,
  naoLidas: ["conversas", "nao-lidas"] as const,
  meusProdutos: ["minha-loja", "produtos"] as const,
  resumoLoja: ["minha-loja", "resumo"] as const,
  relatorio: ["minha-loja", "relatorio"] as const,
  pontos: ["minha-loja", "pontos"] as const,
};

/** Mutação padrão: mostra erro em toast e revalida tudo (o mock é barato). */
function useAcao<A, R>(fn: (a: A) => Promise<R>, opcoes: { sucesso?: string | ((r: R) => string); erroNoFormulario?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries();
      if (opcoes.sucesso) avisar({ tipo: "sucesso", texto: typeof opcoes.sucesso === "function" ? opcoes.sucesso(r) : opcoes.sucesso });
    },
    onError: (e) => {
      if (!opcoes.erroNoFormulario) avisar({ tipo: "erro", texto: mensagemDeErro(e) });
    },
  });
}

// ---------- sessão ----------

export const useSessao = () =>
  useQuery({ queryKey: chaves.sessao, queryFn: () => api.auth.usuarioAtual(), staleTime: Infinity });

export function useSair() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.sair(),
    onSuccess: () => {
      qc.setQueryData(chaves.sessao, null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "sessao" });
    },
  });
}

export const useEditarPerfil = () => useAcao(api.auth.editarPerfil, { sucesso: "Perfil atualizado" });
export const useAtivarVendedor = () =>
  useAcao((d: { nomeLoja: string; bio?: string }) => api.auth.ativarPerfilVendedor(d.nomeLoja, d.bio), {
    sucesso: "Perfil de vendedor ativado! 🎉",
  });

// ---------- catálogo ----------

export const useBusca = (f: FiltrosBusca) =>
  useQuery({ queryKey: chaves.busca(f), queryFn: () => api.busca.buscar(f), placeholderData: (anterior) => anterior });

export const useProduto = (id: Id) => useQuery({ queryKey: chaves.produto(id), queryFn: () => api.produtos.obter(id) });

export const useLoja = (id: Id) => useQuery({ queryKey: chaves.loja(id), queryFn: () => api.busca.vendedor(id) });

export const useProdutosDaLoja = (id: Id) =>
  useQuery({ queryKey: chaves.produtosLoja(id), queryFn: () => api.produtos.doVendedor(id) });

export const useVendedoresAtivos = () =>
  useQuery({ queryKey: chaves.ativosAgora, queryFn: () => api.busca.vendedoresAtivosAgora(), refetchInterval: 60_000 });

// ---------- reservas ----------

export const useMinhasReservas = () =>
  useQuery({ queryKey: chaves.minhasReservas, queryFn: () => api.reservas.minhas(), refetchInterval: 30_000 });

export const useReservasRecebidas = () =>
  useQuery({ queryKey: chaves.recebidas, queryFn: () => api.reservas.recebidas(), refetchInterval: 15_000 });

export const useReserva = (id: Id) =>
  useQuery({ queryKey: chaves.reserva(id), queryFn: () => api.reservas.obter(id), refetchInterval: 15_000 });

export const useReservar = () => useAcao(api.reservas.reservar);
export const useConfirmarReserva = () => useAcao(api.reservas.confirmar, { sucesso: "Reserva confirmada" });
export const useRecusarReserva = () => useAcao(api.reservas.recusar, { sucesso: "Reserva recusada — estoque devolvido" });
export const useCancelarReserva = () => useAcao(api.reservas.cancelar, { sucesso: "Reserva cancelada" });
export const useConfirmarRecebimento = () => useAcao(api.reservas.confirmarRecebimento, { sucesso: "Recebimento confirmado — compra concluída 🎉" });

// ---------- chat (polling simples, como sugerido para o MVP) ----------

export const useConversas = () =>
  useQuery({ queryKey: chaves.conversas, queryFn: () => api.chat.listar(), refetchInterval: 4000 });

export const useConversa = (id: Id) =>
  useQuery({ queryKey: chaves.conversa(id), queryFn: () => api.chat.obter(id), refetchInterval: 2000 });

export const useNaoLidas = (habilitado: boolean) =>
  useQuery({ queryKey: chaves.naoLidas, queryFn: () => api.chat.totalNaoLidas(), refetchInterval: 4000, enabled: habilitado });

export const useAbrirConversa = () => {
  return useMutation({
    mutationFn: (a: { outroId: Id; produtoId?: Id; reservaId?: Id }) =>
      api.chat.abrir(a.outroId, { produtoId: a.produtoId, reservaId: a.reservaId }),
    onError: (e) => avisar({ tipo: "erro", texto: mensagemDeErro(e) }),
  });
};

export function useEnviarMensagem(conversaId: Id) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (texto: string) => api.chat.enviar(conversaId, texto),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: chaves.conversa(conversaId) });
      void qc.invalidateQueries({ queryKey: chaves.conversas });
    },
    onError: (e) => avisar({ tipo: "erro", texto: mensagemDeErro(e) }),
  });
}

export function useMarcarLidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: Id) => api.chat.marcarComoLidas(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: chaves.naoLidas });
      void qc.invalidateQueries({ queryKey: chaves.conversas, exact: true });
    },
  });
}

// ---------- minha loja ----------

export const useMeusProdutos = () => useQuery({ queryKey: chaves.meusProdutos, queryFn: () => api.produtos.meus() });
export const useResumoLoja = () =>
  useQuery({ queryKey: chaves.resumoLoja, queryFn: () => api.vendedor.resumo(), refetchInterval: 15_000 });
export const useRelatorioClientes = () => useQuery({ queryKey: chaves.relatorio, queryFn: () => api.vendedor.relatorio() });
export const usePontos = () => useQuery({ queryKey: chaves.pontos, queryFn: () => api.vendedor.pontos() });

export const useCriarProduto = () => useAcao(api.produtos.criar, { sucesso: "Produto publicado" });
export const useEditarProduto = () =>
  useAcao((a: { id: Id; dados: Parameters<typeof api.produtos.editar>[1] }) => api.produtos.editar(a.id, a.dados), {
    sucesso: "Alterações salvas",
  });
export const usePausarProduto = () => useAcao(api.produtos.pausar, { sucesso: "Produto pausado" });
export const useReativarProduto = () => useAcao(api.produtos.reativar, { sucesso: "Produto reativado" });
export const useRemoverProduto = () => useAcao(api.produtos.remover, { sucesso: "Produto removido" });
export const useAjustarEstoque = () => useAcao((a: { id: Id; delta: number }) => api.produtos.ajustarEstoque(a.id, a.delta));
export const useSalvarPonto = () => useAcao(api.vendedor.salvarPonto, { sucesso: "Ponto de venda salvo", erroNoFormulario: true });
export const useRemoverPonto = () => useAcao(api.vendedor.removerPonto, { sucesso: "Ponto de venda removido" });
export const useEditarLoja = () => useAcao(api.vendedor.editarLoja, { sucesso: "Loja atualizada" });
