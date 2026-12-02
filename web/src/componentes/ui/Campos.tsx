import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cx } from "../../utils/formato";

interface PropsCampo {
  rotulo: string;
  erro?: string;
  ajuda?: ReactNode;
  icone?: ReactNode;
  sufixo?: ReactNode;
}

const baseCampo =
  "w-full rounded-campo border bg-white px-3.5 text-titulo placeholder:text-desabilitado transition-colors outline-none focus:border-titulo focus:ring-1 focus:ring-titulo disabled:bg-superficie";

function Envoltorio({ id, rotulo, erro, ajuda, children }: PropsCampo & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-titulo">
        {rotulo}
      </label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-[13px] font-medium text-primaria-texto">
          {erro}
        </p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="text-[13px] text-secundario">
          {ajuda}
        </p>
      ) : null}
    </div>
  );
}

export const Campo = forwardRef<HTMLInputElement, PropsCampo & InputHTMLAttributes<HTMLInputElement>>(function Campo(
  { rotulo, erro, ajuda, icone, sufixo, className, type, ...resto },
  ref,
) {
  const id = useId();
  const [ver, setVer] = useState(false);
  const senha = type === "password";
  return (
    <Envoltorio id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <div className="relative">
        {icone && <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-secundario">{icone}</span>}
        <input
          ref={ref}
          id={id}
          type={senha && ver ? "text" : type}
          aria-invalid={!!erro || undefined}
          aria-describedby={erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
          className={cx(
            baseCampo,
            "h-12",
            !!icone && "pl-11",
            (senha || !!sufixo) && "pr-12",
            erro ? "border-primaria" : "border-borda-forte",
            className,
          )}
          {...resto}
        />
        {senha ? (
          <button
            type="button"
            onClick={() => setVer((v) => !v)}
            aria-label={ver ? "Ocultar senha" : "Mostrar senha"}
            className="absolute top-1/2 right-1.5 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-secundario hover:bg-superficie"
          >
            {ver ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        ) : (
          sufixo && <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-secundario">{sufixo}</span>
        )}
      </div>
    </Envoltorio>
  );
});

export const AreaTexto = forwardRef<HTMLTextAreaElement, PropsCampo & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function AreaTexto({ rotulo, erro, ajuda, className, ...resto }, ref) {
    const id = useId();
    return (
      <Envoltorio id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
        <textarea
          ref={ref}
          id={id}
          aria-invalid={!!erro || undefined}
          className={cx(baseCampo, "min-h-24 resize-none py-3", erro ? "border-primaria" : "border-borda-forte", className)}
          {...resto}
        />
      </Envoltorio>
    );
  },
);

export const Seletor = forwardRef<HTMLSelectElement, PropsCampo & SelectHTMLAttributes<HTMLSelectElement>>(function Seletor(
  { rotulo, erro, ajuda, className, children, ...resto },
  ref,
) {
  const id = useId();
  return (
    <Envoltorio id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <select
        ref={ref}
        id={id}
        aria-invalid={!!erro || undefined}
        className={cx(
          baseCampo,
          "h-12 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23717171%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_12px_center] bg-no-repeat pr-10",
          erro ? "border-primaria" : "border-borda-forte",
          className,
        )}
        {...resto}
      >
        {children}
      </select>
    </Envoltorio>
  );
});
