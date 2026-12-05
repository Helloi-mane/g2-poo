import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { PostProduto, PostSkeleton } from "../componentes/dominio/Cards";
import { Logo } from "../componentes/layout/Shell";
import { EstadoVazio, Skeleton } from "../componentes/ui/Basicos";
import {
  CategoriaAlimento,
  CategoriaItem,
  EMOJI_CATEGORIA_ALIMENTO,
  EMOJI_CATEGORIA_ITEM,
  ROTULO_CATEGORIA_ALIMENTO,
  ROTULO_CATEGORIA_ITEM,
} from "../dominio/enums";
import { useBusca, useVendedoresAtivos } from "../hooks/dados";
import { cx } from "../utils/formato";

/** Fileira única do topo: comidas primeiro, depois os desapegos. */
const CATEGORIAS = [
  ...Object.values(CategoriaAlimento).map((c) => ({ valor: c as string, rotulo: ROTULO_CATEGORIA_ALIMENTO[c], emoji: EMOJI_CATEGORIA_ALIMENTO[c] })),
  ...Object.values(CategoriaItem).map((c) => ({ valor: c as string, rotulo: ROTULO_CATEGORIA_ITEM[c], emoji: EMOJI_CATEGORIA_ITEM[c] })),
];

/** Quantos posts aparecem por vez; o resto entra conforme a pessoa rola a tela. */
const POR_PAGINA = 6;

export function Inicio() {
  const [params, setParams] = useSearchParams();
  // a categoria fica na URL (?cat=DOCE): voltar de um produto mantém o filtro
  const cat = CATEGORIAS.some((c) => c.valor === params.get("cat")) ? params.get("cat")! : undefined;
  const { data: produtos, isPending } = useBusca({ categorias: cat ? [cat] : undefined });
  const { data: ativos } = useVendedoresAtivos();

  // feed variado: só o que tem estoque, alternando entre vendedores (quem está aberto agora vem antes)
  const feed = useMemo(() => {
    const porLoja = new Map<string, NonNullable<typeof produtos>>();
    for (const p of produtos ?? []) if (p.estoque > 0) porLoja.set(p.vendedorId, [...(porLoja.get(p.vendedorId) ?? []), p]);
    const abertas = new Set(ativos?.map((v) => v.id));
    const filas = [...porLoja.entries()].sort((a, b) => Number(abertas.has(b[0])) - Number(abertas.has(a[0]))).map(([, l]) => [...l]);
    const saida: NonNullable<typeof produtos> = [];
    while (filas.some((f) => f.length)) for (const f of filas) if (f.length) saida.push(f.shift()!);
    return saida;
  }, [produtos, ativos]);

  // scroll infinito: quando o "sensor" no fim da lista aparece na tela, mostra mais POR_PAGINA posts
  const [visiveis, setVisiveis] = useState(POR_PAGINA);
  const sensor = useRef<HTMLDivElement>(null);
  useEffect(() => setVisiveis(POR_PAGINA), [cat]);
  useEffect(() => {
    const alvo = sensor.current;
    if (!alvo) return;
    const observador = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setVisiveis((v) => v + POR_PAGINA);
      },
      { rootMargin: "600px" }, // começa a carregar antes de chegar no fim
    );
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [feed.length, visiveis]);

  const escolher = (valor?: string) => {
    setParams(valor ? { cat: valor } : {}, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rotuloAtual = CATEGORIAS.find((c) => c.valor === cat)?.rotulo;

  return (
    <div className="mx-auto w-full max-w-[520px] lg:pt-6">
      {/* Cabeçalho mobile (no computador o menu de cima já tem logo e busca) */}
      <header className="flex h-14 items-center justify-between bg-white px-4 pt-[env(safe-area-inset-top)] lg:hidden">
        <Logo className="text-[26px]" />
        <Link to="/busca" aria-label="Buscar" className="pressionavel -mr-2 flex size-11 items-center justify-center rounded-full text-titulo">
          <Search className="size-6" strokeWidth={2.2} />
        </Link>
      </header>

      {/* Categorias: tocar filtra o feed aqui mesmo */}
      <nav
        aria-label="Categorias"
        className="sem-scrollbar sticky top-0 z-20 flex gap-3 overflow-x-auto border-b border-borda bg-white/95 px-4 pt-2 pb-3 backdrop-blur lg:top-[72px] lg:rounded-b-2xl lg:px-3"
      >
        <BolinhaCategoria rotulo="Tudo" emoji="✨" ativa={!cat} onClick={() => escolher()} />
        {CATEGORIAS.map((c) => (
          <BolinhaCategoria
            key={c.valor}
            rotulo={c.rotulo}
            emoji={c.emoji}
            ativa={cat === c.valor}
            onClick={() => escolher(cat === c.valor ? undefined : c.valor)}
          />
        ))}
      </nav>

      {/* Feed */}
      <section aria-label={rotuloAtual ? `Produtos: ${rotuloAtual}` : "Feed de produtos"} className="flex flex-col lg:mt-4 lg:gap-4">
        {isPending ? (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        ) : feed.length === 0 ? (
          <EstadoVazio
            emoji="🍽️"
            titulo={rotuloAtual ? `Nada em ${rotuloAtual.toLowerCase()} agora` : "Nada por aqui ainda"}
            texto="Os vendedores publicam ao longo do dia. Dá uma olhada em outra categoria."
            acao={
              cat && (
                <button type="button" onClick={() => escolher()} className="font-bold text-primaria-texto">
                  Ver tudo
                </button>
              )
            }
          />
        ) : (
          <>
            {feed.slice(0, visiveis).map((p, i) => (
              <PostProduto key={p.id} p={p} prioridade={i < 2} />
            ))}
            {visiveis < feed.length ? (
              <div ref={sensor}>
                <PostSkeleton />
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-secundario">Você viu tudo por enquanto 👀</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function BolinhaCategoria({ rotulo, emoji, ativa, onClick }: { rotulo: string; emoji: string; ativa: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativa} className="pressionavel flex w-[68px] shrink-0 flex-col items-center gap-1.5">
      {/* o anel vermelho marca a categoria escolhida */}
      <span className={cx("rounded-full p-[3px] transition-colors", ativa ? "bg-primaria" : "bg-borda")}>
        <span className="flex size-[58px] items-center justify-center rounded-full border-[3px] border-white bg-superficie text-[28px]" aria-hidden>
          {emoji}
        </span>
      </span>
      <span className={cx("max-w-full truncate text-xs", ativa ? "font-bold text-titulo" : "font-medium text-secundario")}>{rotulo}</span>
    </button>
  );
}

/** Grade de carregamento (usada pela Busca). */
export function GradeSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="mt-2 h-4 w-1/3" />
          <Skeleton className="mt-1.5 h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}
