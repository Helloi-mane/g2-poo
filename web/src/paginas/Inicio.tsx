import { ArrowRight, Cookie, Package, Search, Store } from "lucide-react";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { CardProduto, CardVendedor, CardVendedorCircular } from "../componentes/dominio/Cards";
import { CampusAtual, Logo } from "../componentes/layout/Shell";
import { Avatar, EstadoVazio, Segmentado, Skeleton, TituloSecao } from "../componentes/ui/Basicos";
import {
  CategoriaAlimento,
  CategoriaItem,
  EMOJI_CATEGORIA_ALIMENTO,
  EMOJI_CATEGORIA_ITEM,
  ROTULO_CATEGORIA_ALIMENTO,
  ROTULO_CATEGORIA_ITEM,
  TipoProduto,
} from "../dominio/enums";
import type { UsuarioPublico } from "../dominio/tipos";
import { useBusca, useSessao, useVendedoresAtivos } from "../hooks/dados";
import { cx, primeiroNome } from "../utils/formato";

type Aba = "fomes" | "outros";

export function Inicio() {
  const [params, setParams] = useSearchParams();
  const aba: Aba = params.get("aba") === "outros" ? "outros" : "fomes";
  const tipo = aba === "fomes" ? TipoProduto.ALIMENTO : TipoProduto.ITEM;
  const { data: usuario } = useSessao();
  const { data: produtos, isPending } = useBusca({ tipo });
  const { data: ativos } = useVendedoresAtivos();

  const categorias =
    aba === "fomes"
      ? Object.values(CategoriaAlimento).map((c) => ({ valor: c, rotulo: ROTULO_CATEGORIA_ALIMENTO[c], emoji: EMOJI_CATEGORIA_ALIMENTO[c] }))
      : Object.values(CategoriaItem).map((c) => ({ valor: c, rotulo: ROTULO_CATEGORIA_ITEM[c], emoji: EMOJI_CATEGORIA_ITEM[c] }));

  // lojas da aba atual, derivadas dos produtos
  const lojas = useMemo(() => {
    const m = new Map<string, UsuarioPublico>();
    produtos?.forEach((p) => m.set(p.vendedor.id, p.vendedor));
    return [...m.values()];
  }, [produtos]);

  const ativosDaAba = ativos?.filter((v) => lojas.some((l) => l.id === v.id)) ?? [];
  // vitrine variada: intercala as lojas (abertas agora primeiro), como um feed
  const disponiveis = useMemo(() => {
    const porLoja = new Map<string, NonNullable<typeof produtos>>();
    for (const p of produtos ?? []) if (p.estoque > 0) porLoja.set(p.vendedorId, [...(porLoja.get(p.vendedorId) ?? []), p]);
    const abertas = new Set(ativos?.map((v) => v.id));
    const filas = [...porLoja.entries()].sort((a, b) => Number(abertas.has(b[0])) - Number(abertas.has(a[0]))).map(([, l]) => [...l]);
    const saida: NonNullable<typeof produtos> = [];
    while (filas.some((f) => f.length)) for (const f of filas) if (f.length) saida.push(f.shift()!);
    return saida;
  }, [produtos, ativos]);

  return (
    <div className="lg:pt-6">
      {/* Cabeçalho mobile */}
      <header className="bg-white px-4 pt-[max(12px,env(safe-area-inset-top))] lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <CampusAtual />
          </div>
          <Link to="/perfil" aria-label="Perfil">
            {usuario && <Avatar nome={usuario.nome} url={usuario.fotoUrl} tamanho={36} />}
          </Link>
        </div>
        <Link
          to={`/busca?tipo=${tipo}`}
          className="mt-3 flex h-12 items-center gap-3 rounded-full bg-superficie-2 px-4 text-[15px] text-secundario"
        >
          <Search className="size-5 text-primaria" strokeWidth={2.4} />
          {aba === "fomes" ? "Bateu a fome? Busque aqui" : "Livros, eletrônicos, roupas..."}
        </Link>
      </header>

      <div className="hidden items-end justify-between lg:flex">
        <div>
          <p className="text-secundario">Olá, {usuario ? primeiroNome(usuario.nome) : "estudante"} 👋</p>
          <h1 className="text-3xl font-extrabold tracking-tight">O que vai ser hoje?</h1>
        </div>
        <CampusAtual />
      </div>

      <Segmentado<Aba>
        rotulo="Tipo de produto"
        valor={aba}
        onChange={(v) => setParams(v === "fomes" ? {} : { aba: v }, { replace: true })}
        className="sticky top-0 z-20 mt-2 bg-white px-4 lg:static lg:mt-6 lg:px-0"
        opcoes={[
          { valor: "fomes", rotulo: "Fomes", icone: <Cookie className="size-5" /> },
          { valor: "outros", rotulo: "Outros", icone: <Package className="size-5" /> },
        ]}
      />

      {/* Categorias */}
      <nav aria-label="Categorias" className="sem-scrollbar -mb-1 flex gap-3 overflow-x-auto px-4 py-5 lg:gap-4 lg:px-0">
        {categorias.map((c) => (
          <Link
            key={c.valor}
            to={`/busca?tipo=${tipo}&cat=${c.valor}`}
            className="pressionavel group flex w-[72px] shrink-0 flex-col items-center gap-1.5 lg:w-24"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-superficie text-3xl transition-colors group-hover:bg-primaria-suave lg:size-20 lg:text-4xl" aria-hidden>
              {c.emoji}
            </span>
            <span className="text-xs font-semibold text-titulo lg:text-sm">{c.rotulo}</span>
          </Link>
        ))}
      </nav>

      {/* Banners */}
      <section aria-label="Destaques" className="sem-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 lg:grid lg:grid-cols-3 lg:px-0">
        <Banner
          para={`/busca?tipo=${tipo}&agora=1`}
          cor="bg-primaria"
          titulo={aba === "fomes" ? "Disponível agora" : "Retire hoje"}
          texto={ativos ? `${ativosDaAba.length} vendedor${ativosDaAba.length === 1 ? "" : "es"} no campus neste momento` : "Vendedores com ponto ativo"}
          emoji={aba === "fomes" ? "🔥" : "⚡"}
        />
        {aba === "fomes" ? (
          <Banner para="/busca?tipo=ALIMENTO&cat=REFEICAO" cor="bg-[#2E9E5B]" titulo="Marmitas do dia" texto="Reserve até 10h e retire no almoço" emoji="🍱" />
        ) : (
          <Banner para="/busca?tipo=ITEM&cat=LIVROS" cor="bg-[#2C6FD1]" titulo="Fim de semestre" texto="Livros e materiais com preço de veterano" emoji="📚" />
        )}
        {usuario?.perfilVendedor ? (
          <Banner para="/minha-loja/produtos/novo" cor="bg-titulo" titulo="Novo produto" texto="Publique em menos de 1 minuto" emoji="➕" />
        ) : (
          <Banner para="/perfil?ativar=1" cor="bg-titulo" titulo="Venda no Unifood" texto="Ative seu perfil de vendedor grátis" emoji="🏪" />
        )}
      </section>

      {/* Abertos agora */}
      {ativosDaAba.length > 0 && (
        <section className="mt-6 px-4 lg:px-0">
          <TituloSecao>Abertos agora</TituloSecao>
          <div className="sem-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            {ativosDaAba.map((v) => (
              <CardVendedorCircular key={v.id} v={v} />
            ))}
          </div>
        </section>
      )}

      {/* Produtos */}
      <section className="mt-7 px-4 lg:px-0">
        <TituloSecao
          acao={
            <Link to={`/busca?tipo=${tipo}`} className="inline-flex items-center gap-1 text-sm font-bold text-primaria-texto">
              Ver tudo <ArrowRight className="size-4" />
            </Link>
          }
        >
          {aba === "fomes" ? "Para matar a fome" : "Desapegos da galera"}
        </TituloSecao>
        {isPending ? (
          <GradeSkeleton />
        ) : disponiveis.length === 0 ? (
          <EstadoVazio emoji="🍽️" titulo="Nada por aqui ainda" texto="Volte mais tarde — os vendedores publicam ao longo do dia." />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
            {disponiveis.slice(0, 10).map((p, i) => (
              <CardProduto key={p.id} p={p} prioridade={i < 4} />
            ))}
          </div>
        )}
      </section>

      {/* Lojas */}
      {lojas.length > 0 && (
        <section className="mt-8 px-4 lg:px-0">
          <TituloSecao>
            <span className="inline-flex items-center gap-2">
              <Store className="size-5 text-primaria" /> Lojas do campus
            </span>
          </TituloSecao>
          <div className="divide-y divide-borda lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
            {lojas.map((v) => (
              <CardVendedor key={v.id} v={v} />
            ))}
          </div>
        </section>
      )}

      <footer className="hidden pt-16 text-center lg:block">
        <Logo className="text-2xl opacity-40" />
        <p className="mt-1 text-sm text-secundario">Marketplace universitário · pagamento e retirada no campus</p>
      </footer>
    </div>
  );
}

function Banner({ para, cor, titulo, texto, emoji }: { para: string; cor: string; titulo: string; texto: string; emoji: string }) {
  return (
    <Link
      to={para}
      className={cx(
        "pressionavel relative flex h-32 w-[82%] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl p-4 text-white sm:w-[46%] lg:w-auto",
        cor,
      )}
    >
      <span className="absolute top-1 right-2 rotate-12 text-[60px] leading-none select-none lg:text-[68px]" aria-hidden>
        {emoji}
      </span>
      <span className="absolute -right-10 -bottom-12 size-36 rounded-full bg-white/10" aria-hidden />
      <p className="relative max-w-[70%] text-xl leading-tight font-extrabold tracking-tight">{titulo}</p>
      <p className="relative mt-0.5 max-w-[75%] text-[13px] leading-snug text-white/90">{texto}</p>
    </Link>
  );
}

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
