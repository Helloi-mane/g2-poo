import type { ReactNode } from "react";
import { Logo } from "../../componentes/layout/Shell";
import { Imagem } from "../../componentes/ui/Basicos";
import { foto } from "../../mock/seed";

const MOSAICO = [
  "1606313564200-e75d5e30476c",
  "1568901346375-23c9450c58cd",
  "1512621776951-a57141f2eefd",
  "1541167760496-1628856ab772",
  "1512820790803-83ca734da794",
  "1621996346565-e3dbc646d9a9",
];

export function LayoutAuth({ children, topo }: { children: ReactNode; topo?: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-white">
      {/* painel da marca — só desktop */}
      <aside className="sticky top-0 hidden h-dvh w-[46%] gap-8 overflow-hidden bg-primaria lg:flex lg:flex-col lg:p-12">
        <Logo claro className="text-4xl" />
        <div className="relative z-10 max-w-md">
          <h2 className="text-5xl leading-[1.05] font-extrabold tracking-tight text-white">
            Bateu a fome entre uma aula e outra?
          </h2>
          <p className="mt-4 text-lg text-white/85">
            Doces, marmitas e desapegos vendidos por quem estuda com você — retirada no próprio campus.
          </p>
        </div>
        <div className="mt-auto grid min-h-0 grid-cols-3 gap-3 opacity-95 [@media(max-height:760px)]:hidden" aria-hidden>
          {MOSAICO.map((id, i) => (
            <Imagem key={id} src={foto(id, 300)} alt="" className={`aspect-square rounded-2xl ${i % 2 ? "translate-y-4" : ""}`} />
          ))}
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <div className="pt-seguro">{topo}</div>
        <div className="flex flex-1 items-start justify-center px-5 pb-10 lg:items-center lg:px-12">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
