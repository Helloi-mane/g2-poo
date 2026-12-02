import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useEffect, useState } from "react";
import { type Aviso, ouvirAvisos } from "../../utils/avisos";

type AvisoComId = Aviso & { id: string };

/** Toasts no topo da tela. Animação só com CSS para não carregar a lib de animação no bundle inicial. */
export function Toaster() {
  const [avisos, setAvisos] = useState<AvisoComId[]>([]);

  useEffect(
    () =>
      ouvirAvisos((a) => {
        setAvisos((l) => [...l.slice(-2), a]);
        setTimeout(() => setAvisos((l) => l.filter((x) => x.id !== a.id)), a.duracao ?? 3500);
      }),
    [],
  );

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4 lg:top-20"
    >
      {avisos.map((a) => (
        <div
          key={a.id}
          role={a.tipo === "erro" ? "alert" : "status"}
          className="animate-entrar-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card bg-titulo px-4 py-3 text-sm text-white shadow-sheet"
        >
          {a.tipo === "sucesso" && <CircleCheck className="mt-px size-5 shrink-0 text-[#6fd39a]" />}
          {a.tipo === "erro" && <CircleAlert className="mt-px size-5 shrink-0 text-[#ff8a93]" />}
          {a.tipo === "info" && <Info className="mt-px size-5 shrink-0 text-[#8fb8ff]" />}
          <div className="flex-1">
            {a.titulo && <p className="font-bold">{a.titulo}</p>}
            <p className="text-white/90">{a.texto}</p>
          </div>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setAvisos((l) => l.filter((x) => x.id !== a.id))}
            className="-mr-1 rounded-full p-0.5 text-white/60 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
