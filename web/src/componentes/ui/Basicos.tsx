import { ImageOff, Minus, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cx, iniciais } from "../../utils/formato";

// ---------- Chip ----------

export function Chip({
  ativo,
  children,
  icone,
  onClick,
  className,
  contador,
}: {
  ativo?: boolean;
  children: ReactNode;
  icone?: ReactNode;
  onClick?: () => void;
  className?: string;
  contador?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cx(
        "pressionavel inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap",
        ativo ? "border-primaria bg-primaria-suave text-primaria-texto" : "border-borda-forte bg-white text-texto hover:bg-superficie",
        className,
      )}
    >
      {icone}
      {children}
      {!!contador && (
        <span className="ml-0.5 flex size-5 items-center justify-center rounded-full bg-primaria text-[11px] text-white">{contador}</span>
      )}
    </button>
  );
}

// ---------- Badge ----------

export type TomBadge = "vermelho" | "verde" | "ambar" | "azul" | "cinza" | "escuro";
const TONS: Record<TomBadge, string> = {
  vermelho: "bg-primaria-suave text-primaria-texto",
  verde: "bg-sucesso-suave text-sucesso",
  ambar: "bg-alerta-suave text-alerta",
  azul: "bg-info-suave text-info",
  cinza: "bg-neutro-suave text-secundario",
  escuro: "bg-titulo/85 text-white backdrop-blur",
};

export function Badge({ tom = "cinza", children, icone, className }: { tom?: TomBadge; children: ReactNode; icone?: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-bold whitespace-nowrap", TONS[tom], className)}>
      {icone}
      {children}
    </span>
  );
}

export function PontoPulsante({ className }: { className?: string }) {
  return (
    <span className={cx("relative flex size-2", className)} aria-hidden>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-sucesso opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-sucesso" />
    </span>
  );
}

// ---------- Avatar ----------

const CORES_AVATAR = ["#EA1D2C", "#F2994A", "#2E9E5B", "#2C6FD1", "#9B51E0", "#D9467A", "#0F9D9A"];

export function Avatar({ nome, url, tamanho = 40, className }: { nome: string; url?: string; tamanho?: number; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  const cor = CORES_AVATAR[[...nome].reduce((t, c) => t + c.charCodeAt(0), 0) % CORES_AVATAR.length];
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white", className)}
      style={{ width: tamanho, height: tamanho, background: cor, fontSize: tamanho * 0.38 }}
      aria-hidden
    >
      {url && !falhou ? <img src={url} alt="" className="size-full object-cover" onError={() => setFalhou(true)} /> : iniciais(nome)}
    </span>
  );
}

// ---------- Imagem com fallback ----------

export function Imagem({
  src,
  alt,
  className,
  emoji,
  prioridade,
}: {
  src?: string;
  alt: string;
  className?: string;
  emoji?: string;
  prioridade?: boolean;
}) {
  const [estado, setEstado] = useState<"carregando" | "ok" | "erro">(src ? "carregando" : "erro");
  return (
    <div className={cx("relative overflow-hidden bg-superficie-2", className)}>
      {estado !== "erro" && src && (
        <img
          src={src}
          alt={alt}
          loading={prioridade ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setEstado("ok")}
          onError={() => setEstado("erro")}
          className={cx("size-full object-cover transition-opacity duration-300", estado === "ok" ? "opacity-100" : "opacity-0")}
        />
      )}
      {estado === "carregando" && <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,#f2f2f2_0%,#fafafa_50%,#f2f2f2_100%)] bg-[length:200%_100%]" />}
      {estado === "erro" && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primaria-suave to-superficie text-3xl" role="img" aria-label={alt}>
          {emoji ?? <ImageOff className="size-6 text-desabilitado" />}
        </div>
      )}
    </div>
  );
}

// ---------- Stepper de quantidade ----------

export function Stepper({
  valor,
  min = 1,
  max,
  onChange,
  tamanho = "md",
  rotulo = "Quantidade",
}: {
  valor: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  tamanho?: "sm" | "md";
  rotulo?: string;
}) {
  const btn = cx(
    "pressionavel flex items-center justify-center rounded-full text-primaria disabled:text-desabilitado",
    tamanho === "md" ? "size-11" : "size-8",
  );
  return (
    <div
      className={cx("inline-flex items-center rounded-full border border-borda-forte bg-white", tamanho === "md" ? "h-12 px-0.5" : "h-9")}
      role="group"
      aria-label={rotulo}
    >
      <button type="button" className={btn} onClick={() => onChange(valor - 1)} disabled={valor <= min} aria-label="Diminuir">
        <Minus className={tamanho === "md" ? "size-5" : "size-4"} strokeWidth={2.5} />
      </button>
      <output aria-live="polite" className={cx("text-center font-bold text-titulo tabular-nums", tamanho === "md" ? "w-8 text-base" : "w-6 text-sm")}>
        {valor}
      </output>
      <button type="button" className={btn} onClick={() => onChange(valor + 1)} disabled={valor >= max} aria-label="Aumentar">
        <Plus className={tamanho === "md" ? "size-5" : "size-4"} strokeWidth={2.5} />
      </button>
    </div>
  );
}

// ---------- Segmentado (abas Fomes / Outros) ----------

export function Segmentado<T extends string>({
  opcoes,
  valor,
  onChange,
  className,
  rotulo,
}: {
  opcoes: { valor: T; rotulo: string; icone?: ReactNode }[];
  valor: T;
  onChange: (v: T) => void;
  className?: string;
  rotulo: string;
}) {
  return (
    <div role="tablist" aria-label={rotulo} className={cx("flex border-b border-borda", className)}>
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={o.valor}
            role="tab"
            type="button"
            aria-selected={ativo}
            onClick={() => onChange(o.valor)}
            className={cx(
              "relative flex h-12 flex-1 items-center justify-center gap-2 text-[15px] font-bold transition-colors lg:flex-none lg:px-6",
              ativo ? "text-primaria-texto" : "text-secundario hover:text-titulo",
            )}
          >
            {o.icone}
            {o.rotulo}
            <span
              className={cx(
                "absolute inset-x-3 -bottom-px h-[3px] rounded-full bg-primaria transition-transform duration-200",
                ativo ? "scale-x-100" : "scale-x-0",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

// ---------- Skeleton / vazio / título de seção ----------

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-shimmer rounded-card bg-[linear-gradient(90deg,#f2f2f2_0%,#fafafa_50%,#f2f2f2_100%)] bg-[length:200%_100%]", className)} />;
}

export function EstadoVazio({ emoji, titulo, texto, acao }: { emoji: string; titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex size-20 items-center justify-center rounded-full bg-superficie text-4xl" aria-hidden>
        {emoji}
      </div>
      <h2 className="text-lg font-bold">{titulo}</h2>
      {texto && <p className="mt-1 max-w-xs text-sm text-secundario">{texto}</p>}
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  );
}

export function TituloSecao({ children, acao, className }: { children: ReactNode; acao?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-3 flex items-end justify-between gap-3", className)}>
      <h2 className="text-lg font-bold lg:text-xl">{children}</h2>
      {acao}
    </div>
  );
}

export function Divisor({ className }: { className?: string }) {
  return <div className={cx("h-2 bg-superficie lg:hidden", className)} />;
}

export function Estrela({ nota, className }: { nota: number; className?: string }) {
  if (!nota) return <span className={cx("text-xs font-bold text-sucesso", className)}>Novo</span>;
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-[13px] font-bold text-estrela", className)}>
      <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden>
        <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
      </svg>
      {nota.toFixed(1).replace(".", ",")}
      <span className="sr-only">de 5 estrelas</span>
    </span>
  );
}

// ---------- Interruptor (switch) ----------

export function Interruptor({ ativo, onChange, rotulo }: { ativo: boolean; onChange: (v: boolean) => void; rotulo: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ativo}
      aria-label={rotulo}
      onClick={() => onChange(!ativo)}
      className={cx("relative h-7 w-12 shrink-0 rounded-full transition-colors", ativo ? "bg-primaria" : "bg-borda-forte")}
    >
      <span className={cx("absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform", ativo && "translate-x-5")} />
    </button>
  );
}
