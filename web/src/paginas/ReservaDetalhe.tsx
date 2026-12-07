import { CalendarClock, ChevronRight, MapPin, MessageCircle, StickyNote } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { BadgeStatusReserva, ContagemRegressiva, emojiDe, LinhaDoTempoReserva } from "../componentes/dominio/Cards";
import { BarraAcao, TopBar } from "../componentes/layout/Shell";
import { Avatar, Divisor, EstadoVazio, Imagem, Skeleton } from "../componentes/ui/Basicos";
import { Botao, BotaoLink } from "../componentes/ui/Botao";
import { Sheet } from "../componentes/ui/Sheet";
import { StatusReserva } from "../dominio/enums";
import type { ReservaDetalhada } from "../dominio/tipos";
import {
  useAbrirConversa,
  useCancelarReserva,
  useConfirmarRecebimento,
  useConfirmarReserva,
  useRecusarReserva,
  useReserva,
} from "../hooks/dados";
import { dataHora, descreverPonto, reais } from "../utils/formato";

const TITULO_STATUS: Record<StatusReserva, { cliente: string; vendedor: string }> = {
  PENDENTE: { cliente: "Aguardando confirmação", vendedor: "Nova reserva para responder" },
  CONFIRMADA: { cliente: "Reserva confirmada!", vendedor: "Reserva aceita — aguardando o cliente confirmar" },
  CONCLUIDA: { cliente: "Retirada concluída", vendedor: "Venda concluída" },
  RECUSADA: { cliente: "Reserva recusada", vendedor: "Você recusou esta reserva" },
  CANCELADA: { cliente: "Reserva cancelada", vendedor: "Reserva cancelada" },
  EXPIRADA: { cliente: "Reserva expirada", vendedor: "Reserva expirada" },
};

export default function ReservaDetalhe({ visao }: { visao: "cliente" | "vendedor" }) {
  const { id = "" } = useParams();
  const { data: r, isPending, isError } = useReserva(id);
  const voltar = visao === "cliente" ? "/reservas" : "/minha-loja/reservas";

  if (isPending)
    return (
      <>
        <TopBar titulo="Reserva" voltarPara={voltar} />
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      </>
    );
  if (isError || !r)
    return (
      <>
        <TopBar titulo="Reserva" voltarPara={voltar} />
        <EstadoVazio emoji="🧾" titulo="Reserva não encontrada" acao={<BotaoLink to={voltar}>Voltar</BotaoLink>} />
      </>
    );
  return <Conteudo r={r} visao={visao} voltar={voltar} />;
}

function Conteudo({ r, visao, voltar }: { r: ReservaDetalhada; visao: "cliente" | "vendedor"; voltar: string }) {
  const navigate = useNavigate();
  const abrir = useAbrirConversa();
  const confirmar = useConfirmarReserva();
  const recusar = useRecusarReserva();
  const cancelar = useCancelarReserva();
  const receber = useConfirmarRecebimento();
  const [perguntaCancelar, setPerguntaCancelar] = useState(false);

  const outro = visao === "cliente" ? r.vendedor : r.cliente;
  const nomeOutro = visao === "cliente" ? (outro.perfilVendedor?.nomeLoja ?? outro.nome) : outro.nome;
  const ativa = r.status === StatusReserva.PENDENTE || r.status === StatusReserva.CONFIRMADA;
  const total = r.quantidade * r.precoUnitario;

  const conversar = async () => {
    const cid = r.conversaId ?? (await abrir.mutateAsync({ outroId: outro.id, reservaId: r.id }));
    navigate(`/conversas/${cid}`);
  };

  return (
    <div className="lg:mx-auto lg:max-w-3xl lg:pt-2">
      <TopBar titulo={`Reserva #${r.id.slice(-4).toUpperCase()}`} subtitulo={dataHora(r.criadaEm)} voltarPara={voltar} />

      <div className={ativa ? "pb-40 lg:pb-0" : "pb-10"}>
        <section className="px-4 pt-5 lg:px-0">
          <BadgeStatusReserva status={r.status} visao={visao} />
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight">{TITULO_STATUS[r.status][visao]}</h2>
          {r.status === StatusReserva.PENDENTE && (
            <div className="mt-1.5">
              <ContagemRegressiva ate={r.expiraEm} prefixo={visao === "vendedor" ? "Responda em" : "Expira em"} />
            </div>
          )}
          <div className="mt-5 rounded-card border border-borda p-4">
            <LinhaDoTempoReserva r={r} />
          </div>
        </section>

        <Divisor className="mt-5" />

        <section className="px-4 pt-5 lg:px-0 lg:pt-8">
          <h3 className="mb-3 text-base font-bold">Retirada</h3>
          <ul className="flex flex-col gap-4">
            <li className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-superficie-2"><MapPin className="size-[18px]" /></span>
              <div>
                <p className="text-[15px] font-semibold text-titulo">{r.pontoDeRetirada.local}</p>
                <p className="text-[13px] text-secundario">{descreverPonto(r.pontoDeRetirada)}</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-superficie-2"><CalendarClock className="size-[18px]" /></span>
              <div>
                <p className="text-[15px] font-semibold text-titulo">{dataHora(r.horario)}</p>
                <p className="text-[13px] text-secundario">Horário combinado</p>
              </div>
            </li>
            {r.observacao && (
              <li className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-superficie-2"><StickyNote className="size-[18px]" /></span>
                <div>
                  <p className="text-[15px] text-titulo">“{r.observacao}”</p>
                  <p className="text-[13px] text-secundario">Observação do cliente</p>
                </div>
              </li>
            )}
          </ul>
        </section>

        <Divisor className="mt-5" />

        <section className="px-4 pt-5 lg:px-0 lg:pt-8">
          <h3 className="mb-3 text-base font-bold">Resumo</h3>
          <Link to={`/produto/${r.produtoId}`} className="flex items-center gap-3">
            <Imagem src={r.produto.fotoUrl} alt="" emoji={emojiDe(r.produto)} className="size-14 shrink-0 rounded-campo" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-titulo">{r.produto.titulo}</p>
              <p className="text-[13px] text-secundario">
                {r.quantidade} × {reais(r.precoUnitario)}
              </p>
            </div>
            <ChevronRight className="size-5 text-secundario" />
          </Link>
          <div className="mt-4 flex items-center justify-between border-t border-borda pt-4">
            <span className="font-bold text-titulo">Total {visao === "cliente" ? "a pagar" : "a receber"} no encontro</span>
            <span className="text-lg font-extrabold text-titulo">{reais(total)}</span>
          </div>
        </section>

        <Divisor className="mt-5" />

        <section className="px-4 pt-5 lg:px-0 lg:pt-8">
          <h3 className="mb-3 text-base font-bold">{visao === "cliente" ? "Vendedor" : "Cliente"}</h3>
          <div className="flex items-center gap-3">
            <Avatar nome={nomeOutro} url={outro.fotoUrl} tamanho={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-titulo">{nomeOutro}</p>
              <p className="truncate text-[13px] text-secundario">{outro.curso}</p>
            </div>
            <Botao variante="secundaria" tamanho="sm" icone={<MessageCircle className="size-4" />} onClick={conversar} carregando={abrir.isPending}>
              Chat
            </Botao>
          </div>
        </section>
      </div>

      {ativa && (
        <BarraAcao className="lg:mt-10">
          {visao === "vendedor" && r.status === StatusReserva.PENDENTE && (
            <div className="flex gap-3">
              <Botao variante="perigo" tamanho="lg" className="flex-1" onClick={() => recusar.mutate(r.id)} carregando={recusar.isPending}>
                Recusar
              </Botao>
              <Botao tamanho="lg" className="flex-[2]" onClick={() => confirmar.mutate(r.id)} carregando={confirmar.isPending}>
                Aceitar reserva
              </Botao>
            </div>
          )}
          {visao === "vendedor" && r.status === StatusReserva.CONFIRMADA && (
            <div className="flex gap-3">
              <Botao variante="perigo" tamanho="lg" className="flex-1" onClick={() => setPerguntaCancelar(true)}>
                Cancelar
              </Botao>
              <p className="flex flex-[2] items-center text-sm text-secundario">A venda conclui quando o cliente confirmar que recebeu e pagou.</p>
            </div>
          )}
          {visao === "cliente" && r.status === StatusReserva.CONFIRMADA && (
            <Botao tamanho="lg" className="mb-3 w-full bg-sucesso! hover:brightness-95" onClick={() => receber.mutate(r.id)} carregando={receber.isPending}>
              Recebi e paguei
            </Botao>
          )}
          {visao === "cliente" && (
            <div className="flex gap-3">
              <Botao variante="perigo" tamanho="lg" className="flex-1" onClick={() => setPerguntaCancelar(true)}>
                Cancelar
              </Botao>
              <Botao tamanho="lg" className="flex-[2]" icone={<MessageCircle className="size-5" />} onClick={conversar} carregando={abrir.isPending}>
                Falar com vendedor
              </Botao>
            </div>
          )}
        </BarraAcao>
      )}

      <Sheet
        aberto={perguntaCancelar}
        aoFechar={() => setPerguntaCancelar(false)}
        titulo="Cancelar reserva?"
        rodape={
          <div className="flex gap-3">
            <Botao variante="contorno" className="flex-1" onClick={() => setPerguntaCancelar(false)}>
              Voltar
            </Botao>
            <Botao
              className="flex-1"
              carregando={cancelar.isPending}
              onClick={async () => {
                await cancelar.mutateAsync(r.id);
                setPerguntaCancelar(false);
              }}
            >
              Sim, cancelar
            </Botao>
          </div>
        }
      >
        <p className="text-[15px] text-secundario">
          {r.quantidade}× {r.produto.titulo} voltará para o estoque e {visao === "cliente" ? "o vendedor" : "o cliente"} será avisado pelo chat.
        </p>
      </Sheet>
    </div>
  );
}
