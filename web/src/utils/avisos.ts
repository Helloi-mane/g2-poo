/** Barramento simples de avisos (toasts) que funciona fora do React (ex.: no mock). */
export interface Aviso {
  id?: string;
  tipo: "sucesso" | "erro" | "info";
  titulo?: string;
  texto: string;
  duracao?: number;
}

type Ouvinte = (a: Aviso & { id: string }) => void;
const ouvintes = new Set<Ouvinte>();

export function avisar(a: Aviso) {
  const comId = { ...a, id: a.id ?? crypto.randomUUID() };
  ouvintes.forEach((o) => o(comId));
}

export function ouvirAvisos(o: Ouvinte) {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
}
