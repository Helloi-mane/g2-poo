import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../../utils/formato";
import { BotaoIcone } from "./Botao";

/**
 * Bottom sheet no celular, modal centralizado a partir de `md`.
 * Fecha com Esc, clique no fundo ou arrastando para baixo.
 */
export function Sheet({
  aberto,
  aoFechar,
  titulo,
  children,
  rodape,
  largura = "md",
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo?: string;
  children: ReactNode;
  rodape?: ReactNode;
  largura?: "md" | "lg";
}) {
  const idTitulo = useId();
  const painel = useRef<HTMLDivElement>(null);
  const reduzir = useReducedMotion();

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => painel.current?.focus(), 30);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
      if (e.key === "Tab" && painel.current) {
        // focus trap simples
        const focaveis = painel.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focaveis.length) return;
        const primeiro = focaveis[0]!;
        const ultimo = focaveis[focaveis.length - 1]!;
        if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", tecla);
      anterior?.focus?.();
    };
  }, [aberto, aoFechar]);

  const desktop = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;

  return createPortal(
    <AnimatePresence>
      {aberto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
          <motion.div
            className="absolute inset-0 bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={aoFechar}
            aria-hidden
          />
          <motion.div
            ref={painel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titulo ? idTitulo : undefined}
            tabIndex={-1}
            className={cx(
              "relative flex max-h-[92dvh] w-full flex-col rounded-t-sheet bg-white shadow-sheet outline-none md:rounded-sheet",
              largura === "md" ? "md:max-w-lg" : "md:max-w-3xl",
            )}
            initial={reduzir ? { opacity: 0 } : desktop ? { opacity: 0, scale: 0.96, y: 8 } : { y: "100%" }}
            animate={reduzir ? { opacity: 1 } : desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={reduzir ? { opacity: 0 } : desktop ? { opacity: 0, scale: 0.97 } : { y: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 380 }}
            drag={desktop || reduzir ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) aoFechar();
            }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-borda-forte md:hidden" aria-hidden />
            {titulo && (
              <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-2 md:pt-5">
                <h2 id={idTitulo} className="text-lg font-bold">
                  {titulo}
                </h2>
                <BotaoIcone rotulo="Fechar" variante="transparente" onClick={aoFechar} className="-mr-2">
                  <X className="size-5" />
                </BotaoIcone>
              </div>
            )}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {rodape && <div className="border-t border-borda px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{rodape}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
