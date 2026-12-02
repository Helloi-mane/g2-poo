import { useSearchParams } from "react-router";
import { CardReserva } from "../../componentes/dominio/Cards";
import { TopBar } from "../../componentes/layout/Shell";
import { EstadoVazio, Segmentado, Skeleton } from "../../componentes/ui/Basicos";
import { Botao } from "../../componentes/ui/Botao";
import { StatusReserva } from "../../dominio/enums";
import type { ReservaDetalhada } from "../../dominio/tipos";
import { useConcluirReserva, useConfirmarReserva, useRecusarReserva, useReservasRecebidas } from "../../hooks/dados";

type Aba = "pendentes" | "confirmadas" | "historico";

export default function ReservasRecebidas() {
  const [params, setParams] = useSearchParams();
  const aba = (params.get("aba") as Aba | null) ?? "pendentes";
  const { data, isPending } = useReservasRecebidas();
  const pend = data?.filter((r) => r.status === StatusReserva.PENDENTE) ?? [];
  const conf = data?.filter((r) => r.status === StatusReserva.CONFIRMADA) ?? [];
  const hist = data?.filter((r) => r.status !== StatusReserva.PENDENTE && r.status !== StatusReserva.CONFIRMADA) ?? [];
  const lista = aba === "pendentes" ? pend : aba === "confirmadas" ? conf : hist;

  return (
    <div className="lg:pt-2">
      <TopBar titulo="Reservas recebidas" voltarPara="/minha-loja" />
      <Segmentado<Aba>
        rotulo="Status"
        valor={aba}
        onChange={(v) => setParams(v === "pendentes" ? {} : { aba: v }, { replace: true })}
        className="sticky top-14 z-20 bg-white px-4 lg:static lg:px-0"
        opcoes={[
          { valor: "pendentes", rotulo: `Novas${pend.length ? ` (${pend.length})` : ""}` },
          { valor: "confirmadas", rotulo: `Retirar${conf.length ? ` (${conf.length})` : ""}` },
          { valor: "historico", rotulo: "Histórico" },
        ]}
      />
      <div className="grid gap-3 px-4 pt-4 pb-10 lg:grid-cols-2 lg:px-0">
        {isPending ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40" />)
        ) : lista.length === 0 ? (
          <div className="lg:col-span-2">
            <EstadoVazio
              emoji={aba === "pendentes" ? "📭" : aba === "confirmadas" ? "🤝" : "🧾"}
              titulo={aba === "pendentes" ? "Nenhuma reserva nova" : aba === "confirmadas" ? "Nada para entregar" : "Sem histórico ainda"}
              texto={aba === "pendentes" ? "Quando alguém reservar, aparece aqui. Responda em até 2 horas." : undefined}
            />
          </div>
        ) : (
          lista.map((r) => <ComAcoes key={r.id} r={r} />)
        )}
      </div>
    </div>
  );
}

function ComAcoes({ r }: { r: ReservaDetalhada }) {
  const aceitar = useConfirmarReserva();
  const recusar = useRecusarReserva();
  const concluir = useConcluirReserva();
  return (
    <div className="flex flex-col gap-2">
      <CardReserva r={r} visao="vendedor" />
      {r.status === StatusReserva.PENDENTE && (
        <div className="flex gap-2">
          <Botao variante="perigo" tamanho="sm" className="flex-1" onClick={() => recusar.mutate(r.id)} carregando={recusar.isPending}>
            Recusar
          </Botao>
          <Botao tamanho="sm" className="flex-[2]" onClick={() => aceitar.mutate(r.id)} carregando={aceitar.isPending}>
            Aceitar
          </Botao>
        </div>
      )}
      {r.status === StatusReserva.CONFIRMADA && (
        <Botao tamanho="sm" className="bg-sucesso! hover:brightness-95" onClick={() => concluir.mutate(r.id)} carregando={concluir.isPending}>
          Marcar como retirada
        </Botao>
      )}
    </div>
  );
}
