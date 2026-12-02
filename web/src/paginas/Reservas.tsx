import { useState } from "react";
import { CardReserva } from "../componentes/dominio/Cards";
import { EstadoVazio, Segmentado, Skeleton } from "../componentes/ui/Basicos";
import { BotaoLink } from "../componentes/ui/Botao";
import { STATUS_RESERVA_ATIVOS } from "../dominio/enums";
import { useMinhasReservas } from "../hooks/dados";

export default function Reservas() {
  const [aba, setAba] = useState<"ativas" | "historico">("ativas");
  const { data, isPending } = useMinhasReservas();
  const ativas = data?.filter((r) => STATUS_RESERVA_ATIVOS.includes(r.status)) ?? [];
  const historico = data?.filter((r) => !STATUS_RESERVA_ATIVOS.includes(r.status)) ?? [];
  const lista = aba === "ativas" ? ativas : historico;

  return (
    <div className="lg:pt-6">
      <header className="bg-white px-4 pt-[max(16px,env(safe-area-inset-top))] lg:px-0 lg:pt-0">
        <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">Minhas reservas</h1>
      </header>
      <Segmentado
        rotulo="Reservas"
        valor={aba}
        onChange={setAba}
        className="sticky top-0 z-20 mt-2 bg-white px-4 lg:static lg:px-0"
        opcoes={[
          { valor: "ativas", rotulo: `Em andamento${ativas.length ? ` (${ativas.length})` : ""}` },
          { valor: "historico", rotulo: "Histórico" },
        ]}
      />
      <div className="grid gap-3 px-4 pt-4 pb-8 lg:grid-cols-2 lg:px-0">
        {isPending ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36" />)
        ) : lista.length === 0 ? (
          <div className="lg:col-span-2">
            <EstadoVazio
              emoji={aba === "ativas" ? "🛍️" : "🧾"}
              titulo={aba === "ativas" ? "Nenhuma reserva em andamento" : "Seu histórico está vazio"}
              texto="Reserve doces, salgados e marmitas e retire no campus sem fila."
              acao={<BotaoLink to="/">Explorar produtos</BotaoLink>}
            />
          </div>
        ) : (
          lista.map((r) => <CardReserva key={r.id} r={r} visao="cliente" />)
        )}
      </div>
    </div>
  );
}
