import { Clock, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  EMOJI_CATEGORIA_ALIMENTO,
  EMOJI_CATEGORIA_ITEM,
  ROTULO_CONDICAO,
  ROTULO_STATUS_RESERVA,
  StatusReserva,
  TipoProduto,
} from "../../dominio/enums";
import { algumPontoAtivo, proximaAbertura } from "../../dominio/regras";
import type { Produto, ProdutoComVendedor, ReservaDetalhada, UsuarioPublico } from "../../dominio/tipos";
import { cx, dataHora, descreverPonto, diaRelativo, duracaoRestante, hora, reais, tempoDesde } from "../../utils/formato";
import { Avatar, Badge, Estrela, Imagem, PontoPulsante, Skeleton, type TomBadge } from "../ui/Basicos";

export const emojiDe = (p: Produto) =>
  p.tipo === TipoProduto.ALIMENTO ? EMOJI_CATEGORIA_ALIMENTO[p.categoria] : EMOJI_CATEGORIA_ITEM[p.categoria];

/** Hook que re-renderiza a cada `ms` (status "aberto agora", contagens). */
export function useAgora(ms = 30_000) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return agora;
}

export function StatusLoja({ vendedor, compacto }: { vendedor: UsuarioPublico; compacto?: boolean }) {
  const agora = useAgora();
  const pontos = vendedor.perfilVendedor?.pontosDeVenda ?? [];
  const ativo = algumPontoAtivo(pontos, agora);
  if (ativo) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-sucesso">
        <PontoPulsante />
        <span className="truncate">{compacto ? "Aberto agora" : `Aberto · ${ativo.local}`}</span>
      </span>
    );
  }
  const proximas = pontos.map((p) => proximaAbertura(p, agora)).filter((d): d is Date => !!d).sort((a, b) => +a - +b);
  const prox = proximas[0];
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-secundario">
      <Clock className="size-3.5 shrink-0" />
      <span className="truncate">{prox ? `Abre ${diaRelativo(prox).toLowerCase()} às ${hora(prox)}` : "Sem horário definido"}</span>
    </span>
  );
}

// ---------- Produto ----------

export function SeloProduto({ p }: { p: Produto }) {
  if (p.estoque === 0) return <Badge tom="escuro">Esgotado</Badge>;
  if (p.tipo === TipoProduto.ALIMENTO && p.estoque <= 5) return <Badge tom="vermelho" className="bg-white">Últimas {p.estoque}</Badge>;
  if (p.tipo === TipoProduto.ALIMENTO && p.feitoNoDia) return <Badge tom="verde" className="bg-white">Feito hoje</Badge>;
  if (p.tipo === TipoProduto.ITEM) return <Badge tom="cinza" className="bg-white">{ROTULO_CONDICAO[p.condicao]}</Badge>;
  return null;
}

/** Card vertical para grades (Início, Busca). */
export function CardProduto({ p, prioridade }: { p: ProdutoComVendedor; prioridade?: boolean }) {
  const esgotado = p.estoque === 0;
  return (
    <Link to={`/produto/${p.id}`} className="group pressionavel flex flex-col rounded-card outline-offset-4">
      <div className="relative">
        <Imagem
          src={p.fotoUrl}
          alt={p.titulo}
          emoji={emojiDe(p)}
          prioridade={prioridade}
          className={cx("aspect-square w-full rounded-card", esgotado && "opacity-50 grayscale")}
        />
        <div className="absolute top-2 left-2">
          <SeloProduto p={p} />
        </div>
      </div>
      <div className="mt-2 flex flex-col gap-0.5 px-0.5">
        <p className={cx("text-[15px] font-bold", esgotado ? "text-secundario" : "text-titulo")}>{reais(p.preco)}</p>
        <h3 className="line-clamp-2 text-sm leading-snug font-medium text-texto group-hover:text-titulo">{p.titulo}</h3>
        <p className="mt-0.5 truncate text-xs text-secundario">{p.vendedor.perfilVendedor?.nomeLoja ?? p.vendedor.nome}</p>
      </div>
    </Link>
  );
}

/** Post do feed da tela inicial: cabeçalho do vendedor, foto grande, preço e a legenda escrita pelo vendedor. */
export function PostProduto({ p, prioridade }: { p: ProdutoComVendedor; prioridade?: boolean }) {
  const [legendaAberta, setLegendaAberta] = useState(false);
  const nomeLoja = p.vendedor.perfilVendedor?.nomeLoja ?? p.vendedor.nome;
  const legendaLonga = p.descricao.length > 90;
  return (
    <article className="border-b border-borda pb-4 lg:rounded-2xl lg:border lg:pb-3">
      <header className="flex items-center gap-3 px-4 py-3 lg:px-3">
        <Link to={`/loja/${p.vendedor.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar nome={nomeLoja} url={p.vendedor.fotoUrl} tamanho={36} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-bold text-titulo">{nomeLoja}</span>
            <StatusLoja vendedor={p.vendedor} compacto />
          </span>
        </Link>
        <span className="shrink-0 text-xs text-secundario">{tempoDesde(p.criadoEm)}</span>
      </header>

      <Link to={`/produto/${p.id}`} className="relative block" aria-label={`${p.titulo}, ${reais(p.preco)}`}>
        <Imagem src={p.fotoUrl} alt={p.titulo} emoji={emojiDe(p)} prioridade={prioridade} className="aspect-[4/5] w-full lg:rounded-none" />
        <div className="absolute top-3 left-3">
          <SeloProduto p={p} />
        </div>
      </Link>

      <div className="flex items-start gap-3 px-4 pt-3 lg:px-3">
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-extrabold text-titulo">{reais(p.preco)}</p>
          <h3 className="truncate text-[15px] font-semibold text-texto">{p.titulo}</h3>
        </div>
        <Link
          to={`/produto/${p.id}`}
          className="pressionavel inline-flex h-10 shrink-0 items-center rounded-full bg-primaria px-5 text-sm font-bold text-white hover:bg-primaria-forte"
        >
          Reservar
        </Link>
      </div>

      {p.descricao && (
        <div className="mt-1.5 px-4 lg:px-3">
          {/* legenda do vendedor: até 2 linhas, "mais" abre o resto */}
          <p className={cx("text-sm leading-snug whitespace-pre-line text-texto", !legendaAberta && "line-clamp-2")}>
            <span className="font-bold text-titulo">{nomeLoja}</span> {p.descricao}
          </p>
          {legendaLonga && !legendaAberta && (
            <button type="button" onClick={() => setLegendaAberta(true)} className="text-sm font-semibold text-secundario">
              mais
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function PostSkeleton() {
  return (
    <div className="border-b border-borda pb-4 lg:rounded-2xl lg:border">
      <div className="flex items-center gap-3 px-4 py-3">
        <Skeleton className="size-9 rounded-full" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="aspect-[4/5] w-full rounded-none" />
      <Skeleton className="mx-4 mt-3 h-5 w-24" />
      <Skeleton className="mx-4 mt-2 h-4 w-3/4" />
    </div>
  );
}

/** Linha horizontal estilo cardápio (página da loja, listas). */
export function LinhaProduto({ p, para, acoes }: { p: Produto; para?: string; acoes?: React.ReactNode }) {
  const esgotado = p.estoque === 0;
  const conteudo = (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className={cx("line-clamp-2 text-[15px] leading-snug font-semibold", esgotado ? "text-secundario" : "text-titulo")}>{p.titulo}</h3>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-secundario">{p.descricao}</p>
        <div className="mt-auto flex items-center gap-2 pt-2">
          <span className={cx("text-[15px] font-bold", esgotado ? "text-secundario" : "text-titulo")}>{reais(p.preco)}</span>
          {esgotado ? <Badge tom="cinza">Esgotado</Badge> : p.tipo === TipoProduto.ALIMENTO && p.estoque <= 5 && <Badge tom="vermelho">Últimas {p.estoque}</Badge>}
        </div>
        {acoes}
      </div>
      <Imagem src={p.fotoUrl} alt={p.titulo} emoji={emojiDe(p)} className={cx("size-24 shrink-0 rounded-card xs:size-28", esgotado && "opacity-50 grayscale")} />
    </>
  );
  const classe = "flex gap-4 py-4";
  return para ? (
    <Link to={para} className={cx(classe, "pressionavel rounded-card hover:bg-superficie/60 lg:px-3")}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

// ---------- Vendedor ----------

export function CardVendedorCircular({ v }: { v: UsuarioPublico }) {
  const nome = v.perfilVendedor?.nomeLoja ?? v.nome;
  return (
    <Link to={`/loja/${v.id}`} className="pressionavel flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center">
      <span className="relative rounded-full p-[3px] ring-2 ring-sucesso">
        {v.perfilVendedor?.capaUrl ? (
          <Imagem src={v.perfilVendedor.capaUrl.replace("w=1200", "w=200")} alt="" className="size-[68px] rounded-full" />
        ) : (
          <Avatar nome={nome} tamanho={68} />
        )}
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-sucesso px-1.5 py-px text-[10px] font-bold whitespace-nowrap text-white">
          aberto
        </span>
      </span>
      <span className="line-clamp-2 text-xs leading-tight font-semibold text-titulo">{nome}</span>
    </Link>
  );
}

export function CardVendedor({ v }: { v: UsuarioPublico }) {
  const pv = v.perfilVendedor;
  return (
    <Link to={`/loja/${v.id}`} className="pressionavel flex items-center gap-3 rounded-card py-3 hover:bg-superficie/60 lg:px-3">
      {pv?.capaUrl ? <Imagem src={pv.capaUrl.replace("w=1200", "w=200")} alt="" className="size-14 shrink-0 rounded-full" /> : <Avatar nome={pv?.nomeLoja ?? v.nome} tamanho={56} />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold text-titulo">{pv?.nomeLoja ?? v.nome}</p>
        <div className="flex items-center gap-1.5 text-[13px] text-secundario">
          <Estrela nota={pv?.avaliacao ?? 0} />
          <span aria-hidden>•</span>
          <span className="truncate">{v.curso}</span>
        </div>
        <StatusLoja vendedor={v} />
      </div>
    </Link>
  );
}

// ---------- Reserva ----------

export const TOM_STATUS: Record<StatusReserva, TomBadge> = {
  PENDENTE: "ambar",
  CONFIRMADA: "azul",
  CONCLUIDA: "verde",
  RECUSADA: "cinza",
  CANCELADA: "cinza",
  EXPIRADA: "cinza",
};

export function BadgeStatusReserva({ status, visao = "cliente" }: { status: StatusReserva; visao?: "cliente" | "vendedor" }) {
  const rotulo = visao === "vendedor" && status === StatusReserva.PENDENTE ? "Responder" : visao === "vendedor" && status === StatusReserva.CONFIRMADA ? "A retirar" : ROTULO_STATUS_RESERVA[status];
  return <Badge tom={TOM_STATUS[status]}>{rotulo}</Badge>;
}

export function ContagemRegressiva({ ate, prefixo = "Expira em" }: { ate: string; prefixo?: string }) {
  const agora = useAgora(15_000);
  const restante = Date.parse(ate) - agora.getTime();
  return (
    <span className={cx("inline-flex items-center gap-1 text-[13px] font-semibold", restante < 30 * 60_000 ? "text-primaria-texto" : "text-alerta")}>
      <Clock className="size-3.5" />
      {prefixo} {duracaoRestante(restante)}
    </span>
  );
}

export function CardReserva({ r, visao }: { r: ReservaDetalhada; visao: "cliente" | "vendedor" }) {
  const outro = visao === "cliente" ? r.vendedor : r.cliente;
  const nomeOutro = visao === "cliente" ? (outro.perfilVendedor?.nomeLoja ?? outro.nome) : outro.nome;
  return (
    <Link
      to={visao === "cliente" ? `/reservas/${r.id}` : `/minha-loja/reservas/${r.id}`}
      className="pressionavel block rounded-card border border-borda bg-white p-4 transition-shadow hover:shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar nome={nomeOutro} url={outro.fotoUrl} tamanho={28} />
          <span className="truncate text-sm font-bold text-titulo">{nomeOutro}</span>
        </div>
        <BadgeStatusReserva status={r.status} visao={visao} />
      </div>
      <div className="mt-3 flex gap-3">
        <Imagem src={r.produto.fotoUrl} alt={r.produto.titulo} emoji={emojiDe(r.produto)} className="size-16 shrink-0 rounded-campo" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 text-[15px] font-semibold text-titulo">
            {r.quantidade}× {r.produto.titulo}
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-secundario">
            <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{r.pontoDeRetirada.local}</span>
          </p>
          <p className="mt-0.5 text-[13px] text-secundario">{dataHora(r.horario)}</p>
        </div>
        <p className="text-[15px] font-bold text-titulo">{reais(r.quantidade * r.precoUnitario)}</p>
      </div>
      {r.status === StatusReserva.PENDENTE && (
        <div className="mt-3 border-t border-borda pt-3">
          <ContagemRegressiva ate={r.expiraEm} prefixo={visao === "vendedor" ? "Responda em" : "Expira em"} />
        </div>
      )}
    </Link>
  );
}

const ETAPAS = [
  { status: StatusReserva.PENDENTE, rotulo: "Reserva enviada", texto: "Aguardando o vendedor aceitar" },
  { status: StatusReserva.CONFIRMADA, rotulo: "Confirmada pelo vendedor", texto: "Vá ao ponto de retirada e pague no encontro" },
  { status: StatusReserva.CONCLUIDA, rotulo: "Recebida", texto: "Você confirmou que recebeu e pagou" },
];

type EstadoEtapa = "feito" | "atual" | "futuro" | "negativo";

export function LinhaDoTempoReserva({ r }: { r: ReservaDetalhada }) {
  const negativo = r.status === StatusReserva.RECUSADA || r.status === StatusReserva.CANCELADA || r.status === StatusReserva.EXPIRADA;
  let etapas: { rotulo: string; texto: string; estado: EstadoEtapa }[];
  if (negativo) {
    etapas = [
      { ...ETAPAS[0]!, estado: "feito" },
      {
        rotulo: ROTULO_STATUS_RESERVA[r.status],
        texto:
          r.status === StatusReserva.EXPIRADA
            ? "O vendedor não respondeu a tempo. O estoque foi devolvido."
            : r.status === StatusReserva.RECUSADA
              ? "O vendedor não pôde atender. Nada foi cobrado."
              : `Cancelada pelo ${r.canceladaPor === "VENDEDOR" ? "vendedor" : "cliente"}.`,
        estado: "negativo",
      },
    ];
  } else {
    const atual = ETAPAS.findIndex((e) => e.status === r.status);
    etapas = ETAPAS.map((e, i) => ({
      ...e,
      estado: r.status === StatusReserva.CONCLUIDA || i < atual ? "feito" : i === atual ? "atual" : "futuro",
    }));
  }

  return (
    <ol className="relative flex flex-col">
      {etapas.map((e, i) => {
        const proxima = etapas[i + 1];
        const linhaVerde = e.estado === "feito" && proxima && proxima.estado !== "futuro" && proxima.estado !== "negativo";
        return (
          <li key={e.rotulo} className="relative flex gap-3 pb-5 last:pb-0">
            {proxima && (
              <span className={cx("absolute top-6 bottom-0 left-[11px] w-0.5", linhaVerde ? "bg-sucesso" : "bg-borda-forte")} aria-hidden />
            )}
            <span
              className={cx(
                "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2",
                e.estado === "negativo" && "border-desabilitado bg-desabilitado",
                (e.estado === "feito" || e.estado === "atual") && "border-sucesso bg-sucesso",
                e.estado === "atual" && "ring-4 ring-sucesso-suave",
                e.estado === "futuro" && "border-borda-forte bg-white",
              )}
            >
              {e.estado !== "futuro" && (
                <svg viewBox="0 0 24 24" className="size-3.5 stroke-white" fill="none" strokeWidth={3.5} aria-hidden>
                  {e.estado === "negativo" ? <path d="M7 7l10 10M17 7 7 17" /> : <path d="m5 12.5 4.5 4.5L19 7.5" />}
                </svg>
              )}
            </span>
            <div className="-mt-0.5">
              <p className={cx("text-[15px] font-bold", e.estado === "futuro" ? "text-secundario" : "text-titulo")}>{e.rotulo}</p>
              {e.estado !== "feito" && <p className="text-[13px] text-secundario">{e.texto}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function InfoPonto({ ponto, destaque }: { ponto: { local: string; dias: number[]; horaInicio: string; horaFim: string }; destaque?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className={cx("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", destaque ? "bg-sucesso-suave text-sucesso" : "bg-superficie-2 text-titulo")}>
        <MapPin className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-titulo">{ponto.local}</p>
        <p className="text-[13px] text-secundario">{descreverPonto(ponto as Parameters<typeof descreverPonto>[0])}</p>
      </div>
    </div>
  );
}
