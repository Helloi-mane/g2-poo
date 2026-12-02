import { Link } from "react-router";
import { BadgeStatusReserva, emojiDe } from "../componentes/dominio/Cards";
import { Avatar, EstadoVazio, Imagem, Skeleton } from "../componentes/ui/Basicos";
import { BotaoLink } from "../componentes/ui/Botao";
import { useConversas, useSessao } from "../hooks/dados";
import { cx, tempoDesde } from "../utils/formato";

export default function Conversas() {
  const { data: eu } = useSessao();
  const { data, isPending } = useConversas();

  return (
    <div className="lg:mx-auto lg:max-w-3xl lg:pt-6">
      <header className="px-4 pt-[max(16px,env(safe-area-inset-top))] pb-2 lg:px-0 lg:pt-0">
        <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">Conversas</h1>
        <p className="text-sm text-secundario">Combine detalhes da retirada sem expor seu telefone ou e-mail.</p>
      </header>
      {isPending ? (
        <div className="flex flex-col gap-3 p-4 lg:px-0">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : !data?.length ? (
        <EstadoVazio emoji="💬" titulo="Nenhuma conversa ainda" texto="Abra o chat a partir de um produto ou reserva para falar com o vendedor." acao={<BotaoLink to="/">Explorar produtos</BotaoLink>} />
      ) : (
        <ul className="divide-y divide-borda">
          {data.map((c) => {
            const nome = c.outro.perfilVendedor?.nomeLoja ?? c.outro.nome;
            const minha = c.ultimaMensagem?.autorId === eu?.id;
            const produto = c.contexto?.tipo === "PRODUTO" ? c.contexto.produto : c.contexto?.tipo === "RESERVA" ? c.contexto.reserva.produto : undefined;
            return (
              <li key={c.id}>
                <Link to={`/conversas/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-superficie lg:rounded-card lg:px-3">
                  <div className="relative">
                    <Avatar nome={nome} url={c.outro.fotoUrl} tamanho={52} />
                    {produto && (
                      <Imagem src={produto.fotoUrl.replace("w=640", "w=120")} alt="" emoji={emojiDe(produto)} className="absolute -right-1 -bottom-1 size-6 rounded-md border-2 border-white text-xs" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={cx("truncate text-[15px] text-titulo", c.naoLidas ? "font-extrabold" : "font-semibold")}>{nome}</p>
                      <span className={cx("shrink-0 text-xs", c.naoLidas ? "font-bold text-primaria-texto" : "text-secundario")}>{tempoDesde(c.atualizadaEm)}</span>
                    </div>
                    {c.contexto?.tipo === "RESERVA" && (
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <BadgeStatusReserva status={c.contexto.reserva.status} />
                        <span className="truncate text-xs text-secundario">{c.contexto.reserva.produto.titulo}</span>
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className={cx("truncate text-sm", c.naoLidas ? "font-semibold text-titulo" : "text-secundario")}>
                        {c.ultimaMensagem ? `${minha ? "Você: " : ""}${c.ultimaMensagem.texto}` : "Diga olá 👋"}
                      </p>
                      {c.naoLidas > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primaria px-1.5 text-[11px] font-bold text-white">{c.naoLidas}</span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
