import { Check, CheckCheck, ChevronRight, SendHorizontal } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { BadgeStatusReserva, emojiDe } from "../componentes/dominio/Cards";
import { TopBar } from "../componentes/layout/Shell";
import { Avatar, EstadoVazio, Imagem, Skeleton } from "../componentes/ui/Basicos";
import { BotaoLink } from "../componentes/ui/Botao";
import type { ConversaDetalhada } from "../dominio/tipos";
import { useConversa, useEnviarMensagem, useMarcarLidas, useSessao } from "../hooks/dados";
import { cx, diaRelativo, hora, reais } from "../utils/formato";

const SUGESTOES = ["Oi! Ainda está disponível?", "Pode ser no horário combinado?", "Estou chegando!", "Obrigado! 😊"];

export default function Chat() {
  const { id = "" } = useParams();
  const { data: c, isPending, isError } = useConversa(id);
  if (isPending)
    return (
      <div className="flex h-dvh flex-col lg:h-[calc(100dvh-72px)]">
        <TopBar titulo=" " voltarPara="/conversas" />
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-14" />
          <Skeleton className="ml-auto h-10 w-2/3" />
          <Skeleton className="h-10 w-1/2" />
        </div>
      </div>
    );
  if (isError || !c)
    return (
      <>
        <TopBar titulo="Conversa" voltarPara="/conversas" />
        <EstadoVazio emoji="💬" titulo="Conversa não encontrada" acao={<BotaoLink to="/conversas">Ver conversas</BotaoLink>} />
      </>
    );
  return <ChatConteudo c={c} />;
}

function ChatConteudo({ c }: { c: ConversaDetalhada }) {
  const { data: eu } = useSessao();
  const enviar = useEnviarMensagem(c.id);
  const marcar = useMarcarLidas();
  const [texto, setTexto] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const nome = c.outro.perfilVendedor?.nomeLoja ?? c.outro.nome;
  const naoLidas = c.mensagens.filter((m) => m.autorId !== eu?.id && !m.lida).length;

  useEffect(() => {
    if (naoLidas > 0) marcar.mutate(c.id);
  }, [c.id, naoLidas]);

  useLayoutEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [c.mensagens.length]);

  const mandar = (t: string) => {
    const v = t.trim();
    if (!v) return;
    enviar.mutate(v);
    setTexto("");
    area.current?.focus();
  };

  const produto = c.contexto?.tipo === "PRODUTO" ? c.contexto.produto : c.contexto?.tipo === "RESERVA" ? c.contexto.reserva.produto : undefined;
  const linkContexto =
    c.contexto?.tipo === "RESERVA"
      ? c.contexto.reserva.clienteId === eu?.id
        ? `/reservas/${c.contexto.reserva.id}`
        : `/minha-loja/reservas/${c.contexto.reserva.id}`
      : produto
        ? `/produto/${produto.id}`
        : undefined;

  return (
    <div className="flex h-dvh flex-col bg-white lg:mx-auto lg:h-[calc(100dvh-72px)] lg:max-w-3xl">
      <TopBar
        voltarPara="/conversas"
        titulo={
          <Link to={c.outro.perfilVendedor ? `/loja/${c.outro.id}` : "#"} className="inline-flex items-center gap-2">
            <Avatar nome={nome} url={c.outro.fotoUrl} tamanho={28} />
            {nome}
          </Link>
        }
        subtitulo={c.outro.curso}
      />

      {produto && linkContexto && (
        <Link to={linkContexto} className="flex items-center gap-3 border-b border-borda bg-superficie px-4 py-2.5 lg:rounded-card lg:border">
          <Imagem src={produto.fotoUrl.replace("w=640", "w=120")} alt="" emoji={emojiDe(produto)} className="size-10 shrink-0 rounded-campo" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-titulo">{produto.titulo}</p>
            <div className="flex items-center gap-2 text-xs text-secundario">
              {c.contexto?.tipo === "RESERVA" ? (
                <>
                  <BadgeStatusReserva status={c.contexto.reserva.status} />
                  <span>
                    {c.contexto.reserva.quantidade}× · {reais(c.contexto.reserva.quantidade * c.contexto.reserva.precoUnitario)}
                  </span>
                </>
              ) : (
                <span>{reais(produto.preco)}</span>
              )}
            </div>
          </div>
          <ChevronRight className="size-5 text-secundario" />
        </Link>
      )}

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4" role="log" aria-live="polite" aria-label="Mensagens">
        {c.mensagens.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-sm text-secundario">Comece a conversa com {nome}.</p>
          </div>
        )}
        {c.mensagens.map((m, i) => {
          const minha = m.autorId === eu?.id;
          const anterior = c.mensagens[i - 1];
          const novoDia = !anterior || new Date(anterior.enviadaEm).toDateString() !== new Date(m.enviadaEm).toDateString();
          const agrupada = anterior && !novoDia && anterior.autorId === m.autorId;
          return (
            <Fragment key={m.id}>
              {novoDia && (
                <div className="my-3 text-center">
                  <span className="rounded-full bg-superficie-2 px-3 py-1 text-xs font-semibold text-secundario">{diaRelativo(m.enviadaEm)}</span>
                </div>
              )}
              <div className={cx("flex", minha ? "justify-end" : "justify-start", agrupada ? "mt-1" : "mt-3")}>
                <div
                  className={cx(
                    "max-w-[80%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug shadow-[0_1px_1px_rgb(0_0_0/0.04)]",
                    minha ? "rounded-br-md bg-primaria text-white" : "rounded-bl-md bg-superficie-2 text-titulo",
                  )}
                >
                  <p className="break-words whitespace-pre-wrap">{m.texto}</p>
                  <p className={cx("mt-0.5 flex items-center justify-end gap-1 text-[11px]", minha ? "text-white/75" : "text-secundario")}>
                    {hora(m.enviadaEm)}
                    {minha &&
                      (m.lida ? <CheckCheck className="size-3.5" aria-label="Lida" /> : <Check className="size-3.5" aria-label="Enviada" />)}
                  </p>
                </div>
              </div>
            </Fragment>
          );
        })}
        <div ref={fim} />
      </div>

      {c.mensagens.length < 3 && (
        <div className="sem-scrollbar flex gap-2 overflow-x-auto px-4 pb-2">
          {SUGESTOES.map((s) => (
            <button key={s} type="button" onClick={() => mandar(s)} className="pressionavel shrink-0 rounded-full border border-borda-forte px-3 py-1.5 text-sm text-titulo hover:bg-superficie">
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="flex items-end gap-2 border-t border-borda bg-white px-3 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          mandar(texto);
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Mensagem</span>
          <textarea
            ref={area}
            rows={1}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                mandar(texto);
              }
            }}
            maxLength={1000}
            placeholder="Escreva uma mensagem"
            className="max-h-32 min-h-11 w-full resize-none rounded-3xl bg-superficie-2 px-4 py-2.5 text-[15px] text-titulo outline-none [field-sizing:content] placeholder:text-secundario focus:ring-2 focus:ring-titulo"
          />
        </label>
        <button
          type="submit"
          aria-label="Enviar"
          disabled={!texto.trim()}
          className="pressionavel flex size-11 shrink-0 items-center justify-center rounded-full bg-primaria text-white disabled:bg-borda-forte"
        >
          <SendHorizontal className="size-5" />
        </button>
      </form>
    </div>
  );
}
