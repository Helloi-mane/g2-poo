import { ChevronRight, CircleAlert, MessageCircle, Pencil, Share2, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { emojiDe, InfoPonto, StatusLoja, useAgora } from "../componentes/dominio/Cards";
import { BarraAcao, TopBar } from "../componentes/layout/Shell";
import { Badge, Chip, Divisor, EstadoVazio, Estrela, Imagem, Skeleton, Stepper } from "../componentes/ui/Basicos";
import { Botao, BotaoIcone, BotaoLink } from "../componentes/ui/Botao";
import { AreaTexto } from "../componentes/ui/Campos";
import { Sheet } from "../componentes/ui/Sheet";
import {
  ROTULO_CATEGORIA_ALIMENTO,
  ROTULO_CATEGORIA_ITEM,
  ROTULO_CONDICAO,
  StatusProduto,
  TipoProduto,
} from "../dominio/enums";
import { minutosDoDia, pontoAtivoEm } from "../dominio/regras";
import type { DiaDaSemana } from "../dominio/enums";
import type { PontoDeVenda, ProdutoComVendedor } from "../dominio/tipos";
import { useAbrirConversa, useProduto, useReservar, useSessao } from "../hooks/dados";
import { avisar } from "../utils/avisos";
import { cx, diaRelativo, hora, reais } from "../utils/formato";

export default function ProdutoPagina() {
  const { id = "" } = useParams();
  const { data: p, isPending, isError } = useProduto(id);

  if (isPending) return <ProdutoSkeleton />;
  if (isError || !p)
    return (
      <>
        <TopBar />
        <EstadoVazio emoji="🫥" titulo="Produto não encontrado" texto="Ele pode ter sido removido pelo vendedor." acao={<BotaoLink to="/">Voltar ao início</BotaoLink>} />
      </>
    );
  return <ProdutoConteudo p={p} />;
}

function ProdutoConteudo({ p }: { p: ProdutoComVendedor }) {
  const navigate = useNavigate();
  const { data: eu } = useSessao();
  const abrirConversa = useAbrirConversa();
  const meu = eu?.id === p.vendedorId;
  const alimento = p.tipo === TipoProduto.ALIMENTO;
  const indisponivel = p.status !== StatusProduto.ATIVO || p.estoque === 0;
  const pontos = p.vendedor.perfilVendedor?.pontosDeVenda ?? [];
  const loja = p.vendedor.perfilVendedor?.nomeLoja ?? p.vendedor.nome;

  const [qtd, setQtd] = useState(1);
  const [pontoId, setPontoId] = useState(pontos[0]?.id);
  const [horario, setHorario] = useState<string>();
  const [obs, setObs] = useState("");
  const [confirmando, setConfirmando] = useState(false);

  const conversar = async () => {
    const cid = await abrirConversa.mutateAsync({ outroId: p.vendedorId, produtoId: p.id });
    navigate(`/conversas/${cid}`);
  };

  const compartilhar = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.titulo, text: `${p.titulo} — ${reais(p.preco)} no Unifood`, url });
      else {
        await navigator.clipboard.writeText(url);
        avisar({ tipo: "sucesso", texto: "Link copiado" });
      }
    } catch {
      /* usuário cancelou */
    }
  };

  const total = qtd * p.preco;
  const podeReservar = alimento && !meu && !indisponivel && !!pontoId && !!horario;

  return (
    <div className="lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-6">
      {/* Imagem */}
      <div className="relative lg:sticky lg:top-24 lg:self-start">
        <TopBar
          transparente
          className="absolute inset-x-0 top-0 lg:hidden"
          acoes={
            <BotaoIcone rotulo="Compartilhar" variante="clara" onClick={compartilhar}>
              <Share2 className="size-5 text-primaria" />
            </BotaoIcone>
          }
        />
        <Imagem src={p.fotoUrl.replace("w=640", "w=1000")} alt={p.titulo} emoji={emojiDe(p)} prioridade className={cx("aspect-[4/3] w-full lg:aspect-square lg:rounded-2xl", indisponivel && "grayscale-[60%]")} />
      </div>

      {/* Conteúdo */}
      <div className={cx("relative -mt-5 rounded-t-sheet bg-white lg:mt-0 lg:rounded-none", alimento || !meu ? "pb-36 lg:pb-0" : "pb-8")}>
        <div className="px-4 pt-5 lg:px-0 lg:pt-0">
          <div className="hidden items-center justify-between lg:flex">
            <nav aria-label="Trilha" className="flex items-center gap-1 text-sm text-secundario">
              <Link to={alimento ? "/" : "/?aba=outros"} className="hover:text-titulo">
                {alimento ? "Fomes" : "Outros"}
              </Link>
              <ChevronRight className="size-4" />
              <span>{alimento ? ROTULO_CATEGORIA_ALIMENTO[p.categoria] : ROTULO_CATEGORIA_ITEM[p.categoria]}</span>
            </nav>
            <BotaoIcone rotulo="Compartilhar" variante="transparente" onClick={compartilhar}>
              <Share2 className="size-5 text-primaria" />
            </BotaoIcone>
          </div>

          <div className="flex flex-wrap gap-1.5 lg:mt-3">
            {indisponivel ? (
              <Badge tom="escuro">{p.status === StatusProduto.PAUSADO ? "Pausado" : "Esgotado"}</Badge>
            ) : alimento ? (
              <>
                {p.feitoNoDia && <Badge tom="verde">Feito hoje</Badge>}
                {p.estoque <= 5 && <Badge tom="vermelho">Últimas {p.estoque} unidades</Badge>}
              </>
            ) : (
              <Badge tom="cinza">{ROTULO_CONDICAO[p.condicao]}</Badge>
            )}
            <Badge tom="cinza">{alimento ? ROTULO_CATEGORIA_ALIMENTO[p.categoria] : ROTULO_CATEGORIA_ITEM[p.categoria]}</Badge>
          </div>

          <h1 className="mt-2.5 text-2xl leading-tight font-extrabold tracking-tight lg:text-3xl">{p.titulo}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-secundario">{p.descricao}</p>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-titulo">{reais(p.preco)}</span>
            {alimento && !indisponivel && <span className="text-sm text-secundario">{p.estoque} disponíve{p.estoque > 1 ? "is" : "l"}</span>}
          </div>

          {alimento && p.alergenicos && p.alergenicos.length > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-card bg-alerta-suave p-3 text-[13px] text-[#7a5212]">
              <CircleAlert className="mt-px size-4 shrink-0" />
              <span>
                <strong>Contém:</strong> {p.alergenicos.join(", ")}
              </span>
            </div>
          )}

          {meu && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-card border border-borda bg-superficie p-3">
              <p className="text-sm font-semibold text-titulo">Este produto é seu</p>
              <BotaoLink to={`/minha-loja/produtos/${p.id}/editar`} variante="contorno" tamanho="sm" icone={<Pencil className="size-4" />}>
                Editar
              </BotaoLink>
            </div>
          )}
        </div>

        <Divisor className="mt-5" />

        {/* Vendedor */}
        <section className="px-4 pt-4 lg:mt-6 lg:rounded-card lg:border lg:border-borda lg:p-4">
          <Link to={`/loja/${p.vendedorId}`} className="flex items-center gap-3">
            {p.vendedor.perfilVendedor?.capaUrl ? (
              <Imagem src={p.vendedor.perfilVendedor.capaUrl.replace("w=1200", "w=160")} alt="" className="size-12 shrink-0 rounded-full" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-[15px] font-bold text-titulo">
                {loja} <ShieldCheck className="size-4 shrink-0 text-info" aria-label="Verificado Unifesp" />
              </p>
              <div className="flex items-center gap-1.5 text-[13px] text-secundario">
                <Estrela nota={p.vendedor.perfilVendedor?.avaliacao ?? 0} />
                <span aria-hidden>•</span>
                <span>{p.vendedor.numeroDeVendas} vendas</span>
              </div>
              <StatusLoja vendedor={p.vendedor} />
            </div>
            <ChevronRight className="size-5 text-primaria" />
          </Link>
          {!meu && alimento && (
            <Botao variante="contorno" tamanho="sm" bloco className="mt-3" icone={<MessageCircle className="size-4" />} onClick={conversar} carregando={abrirConversa.isPending}>
              Tirar dúvida com {loja}
            </Botao>
          )}
        </section>

        <Divisor className="mt-4" />

        {/* Reserva (só alimentos) ou pontos de encontro */}
        {alimento && !meu && !indisponivel ? (
          <section className="px-4 pt-5 lg:px-0 lg:pt-8">
            <h2 className="text-lg font-bold">Onde e quando retirar</h2>
            <EscolhaPonto pontos={pontos} valor={pontoId} onChange={(id) => { setPontoId(id); setHorario(undefined); }} />
            {pontoId && <EscolhaHorario ponto={pontos.find((x) => x.id === pontoId)!} valor={horario} onChange={setHorario} />}
            <div className="mt-5">
              <AreaTexto rotulo="Observação (opcional)" placeholder="Ex.: sem cobertura, chego 5 min atrasado..." maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} />
            </div>
          </section>
        ) : (
          <section className="px-4 pt-5 lg:px-0 lg:pt-8">
            <h2 className="text-lg font-bold">{alimento ? "Pontos de venda" : "Onde encontrar o vendedor"}</h2>
            {!alimento && <p className="mt-1 text-sm text-secundario">Itens da aba Outros não usam reserva: combine pelo chat e pague no encontro.</p>}
            <div className="mt-4 flex flex-col gap-4">
              {pontos.map((pt) => (
                <InfoPonto key={pt.id} ponto={pt} destaque={pontoAtivoEm(pt, new Date())} />
              ))}
              {pontos.length === 0 && <p className="text-sm text-secundario">O vendedor ainda não cadastrou pontos de venda.</p>}
            </div>
          </section>
        )}

        {/* Barra de ação */}
        {!meu && (
          <BarraAcao className="lg:mt-8">
            {alimento ? (
              indisponivel ? (
                <Botao bloco tamanho="lg" disabled>
                  {p.status === StatusProduto.PAUSADO ? "Indisponível no momento" : "Esgotado"}
                </Botao>
              ) : (
                <div className="flex items-center gap-3">
                  <Stepper valor={qtd} max={p.estoque} onChange={setQtd} />
                  <Botao tamanho="lg" className="flex-1 justify-between! px-5" disabled={!podeReservar} onClick={() => setConfirmando(true)}>
                    <span>{horario ? "Reservar" : "Escolha o horário"}</span>
                    <span>{reais(total)}</span>
                  </Botao>
                </div>
              )
            ) : (
              <Botao bloco tamanho="lg" icone={<MessageCircle className="size-5" />} onClick={conversar} carregando={abrirConversa.isPending} disabled={indisponivel}>
                {indisponivel ? "Já vendido" : "Conversar com o vendedor"}
              </Botao>
            )}
          </BarraAcao>
        )}
      </div>

      {alimento && pontoId && horario && (
        <ConfirmarReserva
          aberto={confirmando}
          aoFechar={() => setConfirmando(false)}
          p={p}
          qtd={qtd}
          ponto={pontos.find((x) => x.id === pontoId)!}
          horario={horario}
          obs={obs}
        />
      )}
    </div>
  );
}

function EscolhaPonto({ pontos, valor, onChange }: { pontos: PontoDeVenda[]; valor?: string; onChange: (id: string) => void }) {
  const agora = useAgora();
  return (
    <div role="radiogroup" aria-label="Ponto de retirada" className="mt-3 flex flex-col gap-2">
      {pontos.map((pt) => {
        const sel = pt.id === valor;
        return (
          <button
            key={pt.id}
            type="button"
            role="radio"
            aria-checked={sel}
            onClick={() => onChange(pt.id)}
            className={cx("pressionavel flex items-center gap-3 rounded-card border-2 p-3 text-left transition-colors", sel ? "border-primaria bg-primaria-suave/40" : "border-borda hover:border-borda-forte")}
          >
            <div className="flex-1">
              <InfoPonto ponto={pt} destaque={pontoAtivoEm(pt, agora)} />
            </div>
            <span className={cx("flex size-5 shrink-0 items-center justify-center rounded-full border-2", sel ? "border-primaria" : "border-borda-forte")}>
              {sel && <span className="size-2.5 rounded-full bg-primaria" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Gera horários de 15 em 15 min nos próximos dias em que o ponto funciona. */
function gerarHorarios(p: PontoDeVenda, de: Date) {
  const dias: { data: Date; slots: Date[] }[] = [];
  for (let i = 0; i < 7 && dias.length < 3; i++) {
    const d = new Date(de);
    d.setDate(de.getDate() + i);
    d.setHours(0, 0, 0, 0);
    if (!p.dias.includes(d.getDay() as DiaDaSemana)) continue;
    const slots: Date[] = [];
    for (let m = minutosDoDia(p.horaInicio); m < minutosDoDia(p.horaFim); m += 15) {
      const s = new Date(d);
      s.setMinutes(m);
      if (s.getTime() > de.getTime() + 10 * 60_000) slots.push(s);
    }
    if (slots.length) dias.push({ data: d, slots });
  }
  return dias;
}

function EscolhaHorario({ ponto, valor, onChange }: { ponto: PontoDeVenda; valor?: string; onChange: (iso: string) => void }) {
  const agora = useAgora(60_000);
  const dias = useMemo(() => gerarHorarios(ponto, agora), [ponto, agora]);
  const [diaIdx, setDiaIdx] = useState(0);
  const dia = dias[Math.min(diaIdx, dias.length - 1)];
  if (!dia) return <p className="mt-4 text-sm text-secundario">Sem horários disponíveis nos próximos dias.</p>;
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-semibold text-titulo">Horário de retirada</p>
      <div className="sem-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {dias.map((d, i) => (
          <Chip key={d.data.toISOString()} ativo={i === diaIdx} onClick={() => setDiaIdx(i)}>
            {diaRelativo(d.data)}
          </Chip>
        ))}
      </div>
      <div role="radiogroup" aria-label="Horário" className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
        {dia.slots.map((s) => {
          const iso = s.toISOString();
          const sel = iso === valor;
          return (
            <button
              key={iso}
              type="button"
              role="radio"
              aria-checked={sel}
              onClick={() => onChange(iso)}
              className={cx("pressionavel h-10 rounded-campo border text-sm font-semibold tabular-nums transition-colors", sel ? "border-primaria bg-primaria text-white" : "border-borda-forte text-titulo hover:bg-superficie")}
            >
              {hora(s)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ConfirmarReserva({
  aberto,
  aoFechar,
  p,
  qtd,
  ponto,
  horario,
  obs,
}: {
  aberto: boolean;
  aoFechar: () => void;
  p: ProdutoComVendedor;
  qtd: number;
  ponto: PontoDeVenda;
  horario: string;
  obs: string;
}) {
  const navigate = useNavigate();
  const reservar = useReservar();
  const confirmar = async () => {
    const r = await reservar.mutateAsync({ produtoId: p.id, quantidade: qtd, pontoDeRetiradaId: ponto.id, horario, observacao: obs });
    aoFechar();
    avisar({ tipo: "sucesso", titulo: "Reserva enviada!", texto: "Avisaremos quando o vendedor confirmar." });
    navigate(`/reservas/${r.id}`, { replace: false });
  };
  return (
    <Sheet
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Confirmar reserva"
      rodape={
        <Botao bloco tamanho="lg" onClick={confirmar} carregando={reservar.isPending}>
          Confirmar reserva · {reais(qtd * p.preco)}
        </Botao>
      }
    >
      <div className="flex gap-3">
        <Imagem src={p.fotoUrl} alt="" className="size-16 shrink-0 rounded-campo" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-titulo">
            {qtd}× {p.titulo}
          </p>
          <p className="text-sm text-secundario">{p.vendedor.perfilVendedor?.nomeLoja}</p>
        </div>
      </div>
      <dl className="mt-5 flex flex-col gap-3 rounded-card bg-superficie p-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-secundario">Retirada</dt>
          <dd className="text-right font-semibold text-titulo">{ponto.local}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-secundario">Quando</dt>
          <dd className="font-semibold text-titulo">
            {diaRelativo(horario)}, {hora(horario)}
          </dd>
        </div>
        {obs && (
          <div className="flex justify-between gap-4">
            <dt className="text-secundario">Observação</dt>
            <dd className="text-right text-titulo">{obs}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4 border-t border-borda pt-3 text-base">
          <dt className="font-bold text-titulo">Total a pagar no encontro</dt>
          <dd className="font-extrabold text-titulo">{reais(qtd * p.preco)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-[13px] leading-relaxed text-secundario">
        O estoque fica separado para você. Se o vendedor não responder em 2 horas, a reserva expira automaticamente. Você pode cancelar enquanto ela não for retirada.
      </p>
    </Sheet>
  );
}

function ProdutoSkeleton() {
  return (
    <div className="lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-6">
      <Skeleton className="aspect-[4/3] w-full rounded-none lg:aspect-square lg:rounded-2xl" />
      <div className="flex flex-col gap-3 p-4 lg:p-0">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-8 w-28" />
      </div>
    </div>
  );
}
