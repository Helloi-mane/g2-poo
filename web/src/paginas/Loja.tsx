import { MessageCircle, ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { useNavigate, useParams } from "react-router";
import { InfoPonto, LinhaProduto, StatusLoja, useAgora } from "../componentes/dominio/Cards";
import { TopBar } from "../componentes/layout/Shell";
import { Avatar, Divisor, EstadoVazio, Estrela, Imagem, Skeleton } from "../componentes/ui/Basicos";
import { Botao, BotaoLink } from "../componentes/ui/Botao";
import { ROTULO_CATEGORIA_ALIMENTO, ROTULO_CATEGORIA_ITEM, TipoProduto } from "../dominio/enums";
import { pontoAtivoEm } from "../dominio/regras";
import type { Produto } from "../dominio/tipos";
import { useAbrirConversa, useLoja, useProdutosDaLoja, useSessao } from "../hooks/dados";

export default function Loja() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data: eu } = useSessao();
  const { data: v, isPending, isError } = useLoja(id);
  const { data: produtos } = useProdutosDaLoja(id);
  const abrir = useAbrirConversa();
  const agora = useAgora();

  // agrupa por categoria, como as seções de um cardápio
  const secoes = useMemo(() => {
    const m = new Map<string, Produto[]>();
    for (const p of produtos ?? []) {
      const nome = p.tipo === TipoProduto.ALIMENTO ? ROTULO_CATEGORIA_ALIMENTO[p.categoria] : ROTULO_CATEGORIA_ITEM[p.categoria];
      m.set(nome, [...(m.get(nome) ?? []), p]);
    }
    return [...m.entries()].map(([nome, lista]) => ({ nome, lista: lista.sort((a, b) => Number(a.estoque === 0) - Number(b.estoque === 0)) }));
  }, [produtos]);

  if (isPending)
    return (
      <div>
        <Skeleton className="h-44 w-full rounded-none lg:mt-6 lg:h-60 lg:rounded-2xl" />
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    );
  if (isError || !v?.perfilVendedor)
    return (
      <>
        <TopBar />
        <EstadoVazio emoji="🏚️" titulo="Loja não encontrada" acao={<BotaoLink to="/">Voltar ao início</BotaoLink>} />
      </>
    );

  const pv = v.perfilVendedor;
  const meu = eu?.id === v.id;

  return (
    <div className="lg:pt-6">
      <div className="relative">
        <TopBar transparente className="absolute inset-x-0 top-0 lg:hidden" />
        <Imagem src={pv.capaUrl} alt="" prioridade className="h-44 w-full sm:h-56 lg:h-64 lg:rounded-2xl" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent lg:rounded-2xl" aria-hidden />
      </div>

      <section className="relative px-4 lg:px-0">
        <div className="-mt-10 flex items-end gap-3">
          <span className="rounded-full border-4 border-white bg-white shadow-card">
            {pv.capaUrl ? <Imagem src={pv.capaUrl.replace("w=1200", "w=200")} alt="" className="size-20 rounded-full" /> : <Avatar nome={pv.nomeLoja} tamanho={80} />}
          </span>
        </div>
        <div className="mt-3 lg:flex lg:items-start lg:justify-between lg:gap-8">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight lg:text-3xl">
              {pv.nomeLoja}
              <ShieldCheck className="size-5 text-info" aria-label="Verificado Unifesp" />
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-secundario">
              <Estrela nota={pv.avaliacao} />
              <span aria-hidden>•</span>
              <span>{v.numeroDeVendas} vendas</span>
              <span aria-hidden>•</span>
              <span>
                {v.nome} · {v.curso}
              </span>
            </div>
            <div className="mt-1.5">
              <StatusLoja vendedor={v} />
            </div>
            {pv.bio && <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-texto">{pv.bio}</p>}
          </div>
          {!meu ? (
            <Botao
              variante="secundaria"
              className="mt-4 w-full lg:mt-0 lg:w-auto"
              icone={<MessageCircle className="size-5" />}
              carregando={abrir.isPending}
              onClick={async () => navigate(`/conversas/${await abrir.mutateAsync({ outroId: v.id })}`)}
            >
              Conversar
            </Botao>
          ) : (
            <BotaoLink to="/minha-loja" variante="secundaria" className="mt-4 w-full lg:mt-0 lg:w-auto">
              Gerenciar minha loja
            </BotaoLink>
          )}
        </div>
      </section>

      <Divisor className="mt-5" />

      <section className="px-4 pt-5 lg:mt-8 lg:rounded-card lg:border lg:border-borda lg:p-5">
        <h2 className="text-lg font-bold">Pontos de venda</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pv.pontosDeVenda.map((p) => (
            <InfoPonto key={p.id} ponto={p} destaque={pontoAtivoEm(p, agora)} />
          ))}
          {pv.pontosDeVenda.length === 0 && <p className="text-sm text-secundario">Ainda não há pontos de venda cadastrados.</p>}
        </div>
      </section>

      <Divisor className="mt-5" />

      {/* navegação por seção */}
      {secoes.length > 1 && (
        <nav aria-label="Seções" className="sem-scrollbar sticky top-0 z-20 flex gap-5 overflow-x-auto border-b border-borda bg-white px-4 lg:top-[72px] lg:mt-6 lg:px-0">
          {secoes.map((s) => (
            <a key={s.nome} href={`#sec-${s.nome}`} className="shrink-0 py-3.5 text-sm font-bold text-secundario hover:text-titulo">
              {s.nome}
            </a>
          ))}
        </nav>
      )}

      <div className="px-4 lg:px-0">
        {produtos && produtos.length === 0 && <EstadoVazio emoji="🧺" titulo="Sem produtos no momento" texto="Volte mais tarde ou mande uma mensagem para a loja." />}
        {secoes.map((s) => (
          <section key={s.nome} id={`sec-${s.nome}`} className="scroll-mt-28 pt-6 lg:scroll-mt-40">
            <h2 className="text-lg font-bold">{s.nome}</h2>
            <div className="divide-y divide-borda lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
              {s.lista.map((p) => (
                <LinhaProduto key={p.id} p={p} para={`/produto/${p.id}`} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
