/**
 * Regras puras do domínio, usadas tanto pelo mock quanto pelas telas.
 * Não dependem de onde os dados vêm.
 */
import type { DiaDaSemana } from "./enums";
import { StatusProduto, TipoProduto } from "./enums";
import type { HoraMinuto, PontoDeVenda, Produto } from "./tipos";

/** Mesma regra de classes.ts (`EMAIL_UNIFESP`). */
export const EMAIL_UNIFESP = /^[^\s@]+@([a-z0-9-]+\.)*unifesp\.br$/;

export function emailValido(email: string): boolean {
  return EMAIL_UNIFESP.test(email.trim().toLowerCase());
}

export function minutosDoDia(h: HoraMinuto): number {
  const [hh, mm] = h.split(":").map(Number);
  return (hh ?? 0) * 60 + (mm ?? 0);
}

export function pontoAtivoEm(p: PontoDeVenda, data: Date): boolean {
  if (!p.dias.includes(data.getDay() as DiaDaSemana)) return false;
  const agora = data.getHours() * 60 + data.getMinutes();
  return agora >= minutosDoDia(p.horaInicio) && agora < minutosDoDia(p.horaFim);
}

export function algumPontoAtivo(pontos: PontoDeVenda[], data = new Date()): PontoDeVenda | undefined {
  return pontos.find((p) => pontoAtivoEm(p, data));
}

/** Regra 8: sem sobreposição de horário no mesmo dia. */
export function pontosConflitam(a: Omit<PontoDeVenda, "id">, b: Omit<PontoDeVenda, "id">): boolean {
  const diaEmComum = a.dias.some((d) => b.dias.includes(d));
  if (!diaEmComum) return false;
  return minutosDoDia(a.horaInicio) < minutosDoDia(b.horaFim) && minutosDoDia(b.horaInicio) < minutosDoDia(a.horaFim);
}

/** Próxima ocorrência (a partir de agora) de um ponto de venda. */
export function proximaAbertura(p: PontoDeVenda, de = new Date()): Date | undefined {
  for (let i = 0; i < 8; i++) {
    const d = new Date(de);
    d.setDate(de.getDate() + i);
    if (!p.dias.includes(d.getDay() as DiaDaSemana)) continue;
    const [h, m] = p.horaInicio.split(":").map(Number);
    const [hf, mf] = p.horaFim.split(":").map(Number);
    const fim = new Date(d);
    fim.setHours(hf ?? 0, mf ?? 0, 0, 0);
    if (fim <= de) continue;
    d.setHours(h ?? 0, m ?? 0, 0, 0);
    return d < de ? de : d;
  }
  return undefined;
}

/** Polimorfismo do planejamento: Alimento pode ser reservado, Item é contato direto. */
export function podeSerReservado(p: Produto): boolean {
  return p.tipo === TipoProduto.ALIMENTO;
}

export function disponivelParaCompra(p: Produto): boolean {
  return p.status === StatusProduto.ATIVO && p.estoque > 0;
}

/** Regra 3: ao chegar a 0 vira ESGOTADO; ao repor sai de ESGOTADO. */
export function statusAposEstoque(p: Produto): StatusProduto {
  if (p.status === StatusProduto.REMOVIDO || p.status === StatusProduto.PAUSADO) return p.status;
  return p.estoque <= 0 ? StatusProduto.ESGOTADO : StatusProduto.ATIVO;
}

export const PRAZO_EXPIRACAO_RESERVA_MS = 2 * 60 * 60 * 1000; // decisão em aberto nº 3 (sugestão: 2h)
export const TAMANHO_MAX_FOTO = 5 * 1024 * 1024;
export const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
