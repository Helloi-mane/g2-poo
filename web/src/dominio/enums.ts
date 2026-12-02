/**
 * Enums do domínio (seção 5 do planejamento).
 * Usamos objetos `as const` + tipo derivado: serializam como string em JSON/API
 * e continuam tipados no front.
 */

export const StatusProduto = {
  ATIVO: "ATIVO",
  PAUSADO: "PAUSADO",
  ESGOTADO: "ESGOTADO",
  REMOVIDO: "REMOVIDO",
} as const;
export type StatusProduto = (typeof StatusProduto)[keyof typeof StatusProduto];

export const StatusReserva = {
  PENDENTE: "PENDENTE",
  CONFIRMADA: "CONFIRMADA",
  CONCLUIDA: "CONCLUIDA",
  RECUSADA: "RECUSADA",
  CANCELADA: "CANCELADA",
  EXPIRADA: "EXPIRADA",
} as const;
export type StatusReserva = (typeof StatusReserva)[keyof typeof StatusReserva];

export const STATUS_RESERVA_ATIVOS: readonly StatusReserva[] = [StatusReserva.PENDENTE, StatusReserva.CONFIRMADA];

export const TipoProduto = {
  ALIMENTO: "ALIMENTO", // aba "Fomes"
  ITEM: "ITEM", // aba "Outros"
} as const;
export type TipoProduto = (typeof TipoProduto)[keyof typeof TipoProduto];

export const CategoriaAlimento = {
  DOCE: "DOCE",
  SALGADO: "SALGADO",
  BEBIDA: "BEBIDA",
  REFEICAO: "REFEICAO",
  LANCHE: "LANCHE",
  SAUDAVEL: "SAUDAVEL",
} as const;
export type CategoriaAlimento = (typeof CategoriaAlimento)[keyof typeof CategoriaAlimento];

export const CategoriaItem = {
  LIVROS: "LIVROS",
  ELETRONICOS: "ELETRONICOS",
  ROUPAS: "ROUPAS",
  MATERIAIS: "MATERIAIS",
  CASA: "CASA",
  SERVICOS: "SERVICOS",
} as const;
export type CategoriaItem = (typeof CategoriaItem)[keyof typeof CategoriaItem];

export const CondicaoItem = {
  NOVO: "NOVO",
  USADO: "USADO",
} as const;
export type CondicaoItem = (typeof CondicaoItem)[keyof typeof CondicaoItem];

/** 0 = domingo ... 6 = sábado (mesmo índice de Date.getDay()). */
export const DiaDaSemana = {
  DOM: 0,
  SEG: 1,
  TER: 2,
  QUA: 3,
  QUI: 4,
  SEX: 5,
  SAB: 6,
} as const;
export type DiaDaSemana = (typeof DiaDaSemana)[keyof typeof DiaDaSemana];

// ---------- Rótulos para a interface ----------

export const ROTULO_CATEGORIA_ALIMENTO: Record<CategoriaAlimento, string> = {
  DOCE: "Doces",
  SALGADO: "Salgados",
  BEBIDA: "Bebidas",
  REFEICAO: "Marmitas",
  LANCHE: "Lanches",
  SAUDAVEL: "Saudável",
};

export const EMOJI_CATEGORIA_ALIMENTO: Record<CategoriaAlimento, string> = {
  DOCE: "🍫",
  SALGADO: "🥟",
  BEBIDA: "🧃",
  REFEICAO: "🍱",
  LANCHE: "🥪",
  SAUDAVEL: "🥗",
};

export const ROTULO_CATEGORIA_ITEM: Record<CategoriaItem, string> = {
  LIVROS: "Livros",
  ELETRONICOS: "Eletrônicos",
  ROUPAS: "Roupas",
  MATERIAIS: "Materiais",
  CASA: "Casa",
  SERVICOS: "Serviços",
};

export const EMOJI_CATEGORIA_ITEM: Record<CategoriaItem, string> = {
  LIVROS: "📚",
  ELETRONICOS: "🎧",
  ROUPAS: "👕",
  MATERIAIS: "📐",
  CASA: "🪴",
  SERVICOS: "🛠️",
};

export const ROTULO_CONDICAO: Record<CondicaoItem, string> = {
  NOVO: "Novo",
  USADO: "Usado",
};

export const ROTULO_STATUS_RESERVA: Record<StatusReserva, string> = {
  PENDENTE: "Aguardando vendedor",
  CONFIRMADA: "Confirmada",
  CONCLUIDA: "Retirada",
  RECUSADA: "Recusada",
  CANCELADA: "Cancelada",
  EXPIRADA: "Expirada",
};

export const ROTULO_STATUS_PRODUTO: Record<StatusProduto, string> = {
  ATIVO: "Ativo",
  PAUSADO: "Pausado",
  ESGOTADO: "Esgotado",
  REMOVIDO: "Removido",
};

export const ROTULO_DIA_CURTO: Record<DiaDaSemana, string> = {
  0: "Dom",
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
};

export const DIAS_ORDENADOS: DiaDaSemana[] = [1, 2, 3, 4, 5, 6, 0];
