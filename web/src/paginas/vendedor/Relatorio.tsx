import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { TopBar } from "../../componentes/layout/Shell";
import { Avatar, Badge, EstadoVazio, Skeleton, TituloSecao } from "../../componentes/ui/Basicos";
import type { ClienteDoRelatorio } from "../../dominio/tipos";
import { useRelatorioClientes } from "../../hooks/dados";
import { cx, diaRelativo, reais } from "../../utils/formato";

/** Relatório de clientes do vendedor. Os números vêm da classe relatorioClientes (Ellen) pela API. */
export default function Relatorio() {
  const { data: r, isPending } = useRelatorioClientes();

  return (
    <div className="lg:pt-2">
      <TopBar titulo="Relatório de clientes" voltarPara="/minha-loja" />
      <div className="px-4 pt-5 pb-10 lg:px-0">
        {isPending || !r ? (
          <div className="grid gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        ) : r.clientes.length === 0 ? (
          <EstadoVazio emoji="📊" titulo="Ainda não há vendas concluídas" texto="Quando você marcar reservas como pagas, seus clientes aparecem aqui." />
        ) : (
          <Conteudo r={r} />
        )}
      </div>
    </div>
  );
}

function Conteudo({ r }: { r: NonNullable<ReturnType<typeof useRelatorioClientes>["data"]> }) {
  const faturamento = r.clientes.reduce((t, c) => t + c.valorTotal, 0);
  const maxHora = Math.max(1, ...r.horariosCompra.map((h) => h.quantidade));
  const horas = [...r.horariosCompra].sort((a, b) => a.hora - b.hora);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero valor={r.clientes.length} rotulo="Clientes que compraram" />
        <Numero valor={reais(faturamento)} rotulo="Total vendido" />
        <Numero valor={r.clientes.filter((c) => c.fiel).length} rotulo="Clientes fiéis (3+ pedidos)" />
        <Numero valor={`${r.taxaCancelamento.toFixed(0)}%`} rotulo="Taxa de cancelamento" />
      </div>

      <section className="mt-8">
        <TituloSecao>Clientes</TituloSecao>
        <ul className="grid gap-3 lg:grid-cols-2">
          {r.clientes.map((c, i) => (
            <CartaoCliente key={c.id} c={c} posicao={i + 1} />
          ))}
        </ul>
      </section>

      {horas.length > 0 && (
        <section className="mt-8">
          <TituloSecao>Horários de compra</TituloSecao>
          <div className="rounded-card border border-borda p-4">
            <ul className="grid gap-2">
              {horas.map((h) => (
                <li key={h.hora} className="flex items-center gap-3 text-sm">
                  <span className="w-10 shrink-0 tabular-nums text-secundario">{String(h.hora).padStart(2, "0")}h</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-superficie">
                    <span className="block h-full rounded-full bg-primaria" style={{ width: `${(h.quantidade / maxHora) * 100}%` }} />
                  </span>
                  <span className="w-20 shrink-0 text-right tabular-nums">
                    {h.quantidade} {h.quantidade === 1 ? "pedido" : "pedidos"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {r.produtosVendidosJuntos.length > 0 && (
        <section className="mt-8">
          <TituloSecao>Comprados juntos</TituloSecao>
          <ul className="grid gap-2">
            {r.produtosVendidosJuntos.slice(0, 5).map((p) => (
              <li key={p.produto1 + p.produto2} className="flex items-center justify-between rounded-card border border-borda p-4 text-sm">
                <span className="font-bold text-titulo">
                  {p.produto1} + {p.produto2}
                </span>
                <span className="text-secundario">{p.vezes}×</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function CartaoCliente({ c, posicao }: { c: ClienteDoRelatorio; posicao: number }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li className="rounded-card border border-borda">
      <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="w-5 shrink-0 text-sm font-bold tabular-nums text-secundario">{posicao}</span>
        <Avatar nome={c.nome} url={c.fotoUrl} tamanho={40} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-bold text-titulo">{c.nome}</span>
            {c.fiel && <Badge tom="verde">Fiel</Badge>}
            {c.inativo && <Badge tom="ambar">Sumiu há 30+ dias</Badge>}
          </span>
          <span className="block text-[13px] text-secundario">
            {c.pedidos} {c.pedidos === 1 ? "pedido" : "pedidos"} · {reais(c.valorTotal)}
          </span>
        </span>
        <Score valor={c.score} />
        <ChevronDown className={cx("size-5 shrink-0 text-desabilitado transition-transform", aberto && "rotate-180")} />
      </button>
      {aberto && (
        <div className="border-t border-borda px-4 py-3 text-sm">
          <dl className="grid grid-cols-2 gap-2">
            <dt className="text-secundario">Gasto médio por pedido</dt>
            <dd className="text-right font-bold tabular-nums">{reais(c.ticketMedio)}</dd>
            <dt className="text-secundario">Última compra</dt>
            <dd className="text-right">{c.ultimaCompra ? diaRelativo(c.ultimaCompra) : "—"}</dd>
          </dl>
          {c.produtosPreferidos.length > 0 && (
            <>
              <p className="mt-3 mb-1 text-secundario">Produtos preferidos</p>
              <ul className="grid gap-1">
                {c.produtosPreferidos.slice(0, 3).map((p) => (
                  <li key={p.nome} className="flex justify-between">
                    <span>{p.nome}</span>
                    <span className="tabular-nums text-secundario">{p.quantidade} un.</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function Score({ valor }: { valor: number }) {
  return (
    <span className="flex shrink-0 flex-col items-end" title="Nota de 0 a 100: frequência, valor gasto e compra recente">
      <span className="text-lg font-extrabold tabular-nums text-titulo">{valor}</span>
      <span className="text-[11px] text-secundario">score</span>
    </span>
  );
}

function Numero({ valor, rotulo }: { valor: number | string; rotulo: string }) {
  return (
    <div className="rounded-card border border-borda bg-white p-4">
      <p className="text-2xl font-extrabold tabular-nums text-titulo">{valor}</p>
      <p className="mt-1 text-[13px] leading-snug text-secundario">{rotulo}</p>
    </div>
  );
}
