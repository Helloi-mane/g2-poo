import { CalendarClock, ChartColumn, ChevronRight, ClipboardList, Eye, MapPin, Package, Plus, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { CardReserva, StatusLoja } from "../../componentes/dominio/Cards";
import { TopBar } from "../../componentes/layout/Shell";
import { Skeleton } from "../../componentes/ui/Basicos";
import { BotaoLink } from "../../componentes/ui/Botao";
import { StatusReserva } from "../../dominio/enums";
import { useReservasRecebidas, useResumoLoja, useSessao } from "../../hooks/dados";
import { cx, reais } from "../../utils/formato";

export default function Painel() {
  const { data: u } = useSessao();
  const { data: r } = useResumoLoja();
  const { data: reservas } = useReservasRecebidas();
  const pendentes = reservas?.filter((x) => x.status === StatusReserva.PENDENTE) ?? [];
  if (!u?.perfilVendedor) return null;

  return (
    <div className="lg:pt-2">
      <TopBar
        titulo="Minha loja"
        voltarPara="/perfil"
        acoes={
          <Link to={`/loja/${u.id}`} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-primaria-texto hover:bg-primaria-suave">
            <Eye className="size-4" /> <span className="hidden xs:inline">Ver loja</span>
          </Link>
        }
      />
      <div className="px-4 pt-5 pb-10 lg:px-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-secundario">Olá, {u.nome.split(" ")[0]}</p>
            <h2 className="text-2xl font-extrabold tracking-tight">{u.perfilVendedor.nomeLoja}</h2>
            <div className="mt-1">
              <StatusLoja vendedor={u} />
            </div>
          </div>
          <BotaoLink to="/minha-loja/produtos/novo" icone={<Plus className="size-5" />}>
            Novo produto
          </BotaoLink>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {r ? (
            <>
              <Indicador valor={r.reservasPendentes} rotulo="Reservas pendentes" destaque={r.reservasPendentes > 0} para="/minha-loja/reservas" />
              <Indicador valor={r.reservasConfirmadas} rotulo="Aguardando retirada" para="/minha-loja/reservas?aba=confirmadas" />
              <Indicador valor={r.vendidasHoje} rotulo="Unidades vendidas hoje" />
              <Indicador valor={reais(r.faturamentoHoje)} rotulo="Recebido hoje" />
            </>
          ) : (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)
          )}
        </div>

        {pendentes.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Responder agora</h2>
              <Link to="/minha-loja/reservas" className="text-sm font-bold text-primaria-texto">
                Ver todas
              </Link>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {pendentes.slice(0, 4).map((x) => (
                <CardReserva key={x.id} r={x} visao="vendedor" />
              ))}
            </div>
          </section>
        )}

        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Gerenciar</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Atalho para="/minha-loja/produtos" Icone={Package} titulo="Produtos e estoque" texto={r ? `${r.produtosAtivos} ativos · ${r.produtosEsgotados} esgotados` : "…"} />
            <Atalho para="/minha-loja/reservas" Icone={ClipboardList} titulo="Reservas recebidas" texto="Aceitar, recusar e concluir" />
            <Atalho para="/minha-loja/pontos" Icone={MapPin} titulo="Pontos de venda" texto={`${u.perfilVendedor.pontosDeVenda.length} cadastrado(s)`} />
            <Atalho para="/minha-loja/relatorio" Icone={ChartColumn} titulo="Relatório de clientes" texto="Quem compra, quanto e quando" />
          </div>
        </section>

        {u.perfilVendedor.pontosDeVenda.length === 0 && (
          <Link to="/minha-loja/pontos?primeiro=1" className="mt-6 flex items-center gap-3 rounded-card bg-alerta-suave p-4 text-[#7a5212]">
            <CalendarClock className="size-6 shrink-0" />
            <span className="flex-1 text-sm">
              <strong className="block">Cadastre um ponto de venda</strong>
              Sem ponto de venda, os clientes não conseguem reservar seus produtos.
            </span>
            <ChevronRight className="size-5" />
          </Link>
        )}
      </div>
    </div>
  );
}

function Indicador({ valor, rotulo, destaque, para }: { valor: number | string; rotulo: string; destaque?: boolean; para?: string }) {
  const conteudo = (
    <>
      <p className={cx("text-2xl font-extrabold tabular-nums", destaque ? "text-white" : "text-titulo")}>{valor}</p>
      <p className={cx("mt-1 text-[13px] leading-snug", destaque ? "text-white/90" : "text-secundario")}>{rotulo}</p>
    </>
  );
  const classe = cx("rounded-card p-4", destaque ? "bg-primaria" : "border border-borda bg-white");
  return para ? (
    <Link to={para} className={cx(classe, "pressionavel")}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

function Atalho({ para, Icone, titulo, texto }: { para: string; Icone: LucideIcon; titulo: string; texto: string }) {
  return (
    <Link to={para} className="pressionavel flex items-center gap-3 rounded-card border border-borda p-4 hover:shadow-card">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primaria-suave text-primaria">
        <Icone className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-titulo">{titulo}</span>
        <span className="block truncate text-[13px] text-secundario">{texto}</span>
      </span>
      <ChevronRight className="size-5 text-desabilitado" />
    </Link>
  );
}
