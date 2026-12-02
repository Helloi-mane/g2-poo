import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { cx } from "../../utils/formato";

type Variante = "primaria" | "secundaria" | "contorno" | "fantasma" | "neutra" | "perigo";
type Tamanho = "sm" | "md" | "lg";

const VARIANTES: Record<Variante, string> = {
  primaria: "bg-primaria text-white hover:bg-primaria-forte disabled:bg-borda-forte disabled:text-white",
  secundaria: "bg-primaria-suave text-primaria-texto hover:bg-[#fbdade] disabled:opacity-50",
  contorno: "border border-borda-forte bg-white text-titulo hover:bg-superficie disabled:opacity-50",
  fantasma: "text-primaria-texto hover:bg-primaria-suave disabled:opacity-50",
  neutra: "bg-superficie-2 text-titulo hover:bg-borda disabled:opacity-50",
  perigo: "border border-borda-forte bg-white text-primaria-texto hover:bg-primaria-suave disabled:opacity-50",
};

const TAMANHOS: Record<Tamanho, string> = {
  sm: "h-9 px-3.5 text-sm gap-1.5",
  md: "h-12 px-5 text-[15px] gap-2",
  lg: "h-14 px-6 text-base gap-2",
};

interface PropsComuns {
  variante?: Variante;
  tamanho?: Tamanho;
  bloco?: boolean;
  carregando?: boolean;
  icone?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function classesBotao({ variante = "primaria", tamanho = "md", bloco, className }: PropsComuns) {
  return cx(
    "pressionavel inline-flex select-none items-center justify-center rounded-full font-bold whitespace-nowrap disabled:cursor-not-allowed",
    VARIANTES[variante],
    TAMANHOS[tamanho],
    bloco && "w-full",
    className,
  );
}

export function Botao({
  variante,
  tamanho,
  bloco,
  carregando,
  icone,
  children,
  className,
  disabled,
  type = "button",
  ...resto
}: PropsComuns & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={classesBotao({ variante, tamanho, bloco, className })}
      {...resto}
    >
      {carregando ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : icone}
      {children}
    </button>
  );
}

export function BotaoLink({ variante, tamanho, bloco, icone, children, className, ...resto }: PropsComuns & LinkProps) {
  return (
    <Link className={classesBotao({ variante, tamanho, bloco, className })} {...resto}>
      {icone}
      {children}
    </Link>
  );
}

export function BotaoIcone({
  rotulo,
  children,
  className,
  variante = "neutra",
  ...resto
}: { rotulo: string; variante?: "neutra" | "clara" | "transparente" } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      className={cx(
        "pressionavel inline-flex size-10 shrink-0 items-center justify-center rounded-full text-titulo disabled:opacity-40",
        variante === "neutra" && "bg-superficie-2 hover:bg-borda",
        variante === "clara" && "bg-white/95 shadow-card backdrop-blur hover:bg-white",
        variante === "transparente" && "hover:bg-superficie-2",
        className,
      )}
      {...resto}
    >
      {children}
    </button>
  );
}
