import { ROTULO_DIA_CURTO, DIAS_ORDENADOS } from "../dominio/enums";
import type { DiaDaSemana } from "../dominio/enums";
import type { PontoDeVenda } from "../dominio/tipos";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (v: number) => moeda.format(v);

export function hora(iso: string | Date) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function diaRelativo(iso: string | Date): string {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  const amanha = new Date();
  amanha.setDate(hoje.getDate() + 1);
  if (d.toDateString() === hoje.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  if (d.toDateString() === amanha.toDateString()) return "Amanhã";
  return d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(".", "");
}

export function dataHora(iso: string | Date) {
  return `${diaRelativo(iso)}, ${hora(iso)}`;
}

/** "agora", "5 min", "2 h", "3 d" */
export function tempoDesde(iso: string): string {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

export function duracaoRestante(ms: number): string {
  if (ms <= 0) return "0 min";
  const totalMin = Math.ceil(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m} min`;
}

/** [1,2,3,4,5] -> "Seg a Sex"; [1,3,5] -> "Seg, Qua, Sex" */
export function descreverDias(dias: DiaDaSemana[]): string {
  const ordenados = DIAS_ORDENADOS.filter((d) => dias.includes(d));
  if (ordenados.length === 7) return "Todos os dias";
  const idx = ordenados.map((d) => DIAS_ORDENADOS.indexOf(d));
  const consecutivos = idx.length > 2 && idx.every((v, i) => i === 0 || v === idx[i - 1]! + 1);
  if (consecutivos) return `${ROTULO_DIA_CURTO[ordenados[0]!]} a ${ROTULO_DIA_CURTO[ordenados.at(-1)!]}`;
  return ordenados.map((d) => ROTULO_DIA_CURTO[d]).join(", ");
}

export function descreverPonto(p: PontoDeVenda) {
  return `${descreverDias(p.dias)} · ${p.horaInicio.replace(":00", "h").replace(":", "h")}–${p.horaFim.replace(":00", "h").replace(":", "h")}`;
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

export function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}
