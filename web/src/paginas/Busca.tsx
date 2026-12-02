import { ChevronLeft, Clock, SlidersHorizontal, X, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { CardProduto } from "../componentes/dominio/Cards";
import { Botao, BotaoIcone } from "../componentes/ui/Botao";
import { Chip, EstadoVazio, Interruptor } from "../componentes/ui/Basicos";
import { Sheet } from "../componentes/ui/Sheet";
import {
  CategoriaAlimento,
  CategoriaItem,
  ROTULO_CATEGORIA_ALIMENTO,
  ROTULO_CATEGORIA_ITEM,
  TipoProduto,
} from "../dominio/enums";
import type { FiltrosBusca, UsuarioPublico } from "../dominio/tipos";
import { useBusca } from "../hooks/dados";
import { cx } from "../utils/formato";
import { GradeSkeleton } from "./Inicio";

const CHAVE_RECENTES = "unifood:buscas-recentes";
const SUGESTOES = ["brownie", "marmita", "café", "hambúrguer", "livro", "fone"];

const ORDENS: { valor: NonNullable<FiltrosBusca["ordenarPor"]>; rotulo: string }[] = [
  { valor: "RELEVANCIA", rotulo: "Relevância" },
  { valor: "MENOR_PRECO", rotulo: "Menor preço" },
  { valor: "MAIOR_PRECO", rotulo: "Maior preço" },
  { valor: "RECENTES", rotulo: "Mais recentes" },
];

const FAIXAS = [
  { rotulo: "Até R$ 10", min: undefined, max: 10 },
  { rotulo: "R$ 10 a 25", min: 10, max: 25 },
  { rotulo: "R$ 25 a 100", min: 25, max: 100 },
  { rotulo: "Acima de R$ 100", min: 100, max: undefined },
];

function lerRecentes(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function gravarRecentes(l: string[]) {
  try {
    localStorage.setItem(CHAVE_RECENTES, JSON.stringify(l));
  } catch {
    /* ignora */
  }
}

/** Filtros vivem na URL: dá pra compartilhar e o "voltar" do celular funciona. */
function useFiltrosUrl() {
  const [p, setP] = useSearchParams();
  const filtros: FiltrosBusca = {
    texto: p.get("q") ?? undefined,
    tipo: (p.get("tipo") as TipoProduto | null) ?? undefined,
    categorias: p.get("cat")?.split(",").filter(Boolean),
    precoMin: p.get("min") ? Number(p.get("min")) : undefined,
    precoMax: p.get("max") ? Number(p.get("max")) : undefined,
    disponivelAgora: p.get("agora") === "1",
    vendedorId: p.get("vendedor") ?? undefined,
    ordenarPor: (p.get("ordem") as FiltrosBusca["ordenarPor"]) ?? "RELEVANCIA",
  };
  const atualizar = (novo: Partial<FiltrosBusca>) => {
    const f = { ...filtros, ...novo };
    const q = new URLSearchParams();
    if (f.texto) q.set("q", f.texto);
    if (f.tipo) q.set("tipo", f.tipo);
    if (f.categorias?.length) q.set("cat", f.categorias.join(","));
    if (f.precoMin != null) q.set("min", String(f.precoMin));
    if (f.precoMax != null) q.set("max", String(f.precoMax));
    if (f.disponivelAgora) q.set("agora", "1");
    if (f.vendedorId) q.set("vendedor", f.vendedorId);
    if (f.ordenarPor && f.ordenarPor !== "RELEVANCIA") q.set("ordem", f.ordenarPor);
    setP(q, { replace: true });
  };
  return { filtros, atualizar };
}

export default function Busca() {
  const navigate = useNavigate();
  const { filtros, atualizar } = useFiltrosUrl();
  const [texto, setTexto] = useState(filtros.texto ?? "");
  const [recentes, setRecentes] = useState(lerRecentes);
  const [sheet, setSheet] = useState(false);

  // debounce da digitação
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filtros.texto ?? "") !== texto.trim()) atualizar({ texto: texto.trim() || undefined });
    }, 250);
    return () => clearTimeout(t);
  }, [texto]);

  const temFiltro =
    !!filtros.texto || !!filtros.tipo || !!filtros.categorias?.length || filtros.precoMin != null || filtros.precoMax != null || !!filtros.disponivelAgora || !!filtros.vendedorId;
  const qtdFiltros =
    (filtros.categorias?.length ?? 0) + Number(filtros.precoMin != null || filtros.precoMax != null) + Number(!!filtros.vendedorId) + Number(filtros.ordenarPor !== "RELEVANCIA");

  const { data: resultados, isPending, isFetching } = useBusca(filtros);
  const { data: todos } = useBusca({});
  const vendedores = useMemo(() => {
    const m = new Map<string, UsuarioPublico>();
    todos?.forEach((p) => m.set(p.vendedor.id, p.vendedor));
    return [...m.values()];
  }, [todos]);

  const salvarRecente = (t: string) => {
    const v = t.trim();
    if (!v) return;
    const l = [v, ...recentes.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 6);
    setRecentes(l);
    gravarRecentes(l);
  };

  const limpar = () => {
    setTexto("");
    atualizar({ texto: undefined, tipo: undefined, categorias: undefined, precoMin: undefined, precoMax: undefined, disponivelAgora: false, vendedorId: undefined, ordenarPor: "RELEVANCIA" });
  };

  const painel = <PainelFiltros filtros={filtros} atualizar={atualizar} vendedores={vendedores} />;

  return (
    <div className="lg:flex lg:gap-10 lg:pt-6">
      {/* filtros laterais (desktop) */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sem-scrollbar sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pb-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Filtros</h2>
            {temFiltro && (
              <button type="button" onClick={limpar} className="text-sm font-bold text-primaria-texto hover:underline">
                Limpar
              </button>
            )}
          </div>
          {painel}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <h1 className="sr-only">Buscar produtos</h1>
        <div className="sticky top-0 z-20 bg-white pt-[max(8px,env(safe-area-inset-top))] lg:top-[72px] lg:pt-0">
          <form
            role="search"
            className="flex items-center gap-1 px-2 lg:px-0"
            onSubmit={(e) => {
              e.preventDefault();
              salvarRecente(texto);
              (document.activeElement as HTMLElement | null)?.blur();
            }}
          >
            <BotaoIcone rotulo="Voltar" variante="transparente" onClick={() => navigate(-1)} className="lg:hidden">
              <ChevronLeft className="size-6 text-primaria" strokeWidth={2.4} />
            </BotaoIcone>
            <label className="flex h-12 flex-1 items-center gap-2 rounded-full bg-superficie-2 pr-1.5 pl-4 focus-within:ring-2 focus-within:ring-titulo">
              <span className="sr-only">Buscar</span>
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onBlur={() => salvarRecente(texto)}
                autoFocus={!temFiltro}
                type="search"
                enterKeyHint="search"
                placeholder="Buscar produtos ou lojas"
                className="w-full bg-transparent text-[15px] text-titulo outline-none placeholder:text-secundario [&::-webkit-search-cancel-button]:hidden"
              />
              {texto && (
                <button type="button" aria-label="Limpar texto" onClick={() => setTexto("")} className="flex size-9 items-center justify-center rounded-full text-secundario hover:bg-borda">
                  <X className="size-4" />
                </button>
              )}
            </label>
          </form>

          {/* chips rápidos */}
          <div className="sem-scrollbar flex gap-2 overflow-x-auto px-4 py-3 lg:px-0">
            <Chip icone={<SlidersHorizontal className="size-4" />} onClick={() => setSheet(true)} contador={qtdFiltros} className="lg:hidden">
              Filtros
            </Chip>
            <Chip ativo={filtros.disponivelAgora} icone={<Zap className="size-4" />} onClick={() => atualizar({ disponivelAgora: !filtros.disponivelAgora })}>
              Disponível agora
            </Chip>
            <Chip ativo={filtros.tipo === TipoProduto.ALIMENTO} onClick={() => atualizar({ tipo: filtros.tipo === TipoProduto.ALIMENTO ? undefined : TipoProduto.ALIMENTO, categorias: undefined })}>
              🍔 Fomes
            </Chip>
            <Chip ativo={filtros.tipo === TipoProduto.ITEM} onClick={() => atualizar({ tipo: filtros.tipo === TipoProduto.ITEM ? undefined : TipoProduto.ITEM, categorias: undefined })}>
              📦 Outros
            </Chip>
            {FAIXAS.slice(0, 2).map((f) => (
              <Chip
                key={f.rotulo}
                ativo={filtros.precoMin === f.min && filtros.precoMax === f.max}
                onClick={() =>
                  filtros.precoMin === f.min && filtros.precoMax === f.max
                    ? atualizar({ precoMin: undefined, precoMax: undefined })
                    : atualizar({ precoMin: f.min, precoMax: f.max })
                }
              >
                {f.rotulo}
              </Chip>
            ))}
          </div>
        </div>

        <div className="px-4 pb-8 lg:px-0">
          {!temFiltro ? (
            <SemBusca
              recentes={recentes}
              aoEscolher={(t) => {
                setTexto(t);
                salvarRecente(t);
              }}
              aoLimpar={() => {
                setRecentes([]);
                gravarRecentes([]);
              }}
            />
          ) : isPending ? (
            <GradeSkeleton />
          ) : !resultados?.length ? (
            <EstadoVazio
              emoji="🔍"
              titulo="Nenhum resultado"
              texto={filtros.disponivelAgora ? "Ninguém está vendendo isso agora. Tente desligar “Disponível agora”." : "Tente outra palavra ou remova alguns filtros."}
              acao={
                <Botao variante="secundaria" onClick={limpar}>
                  Limpar filtros
                </Botao>
              }
            />
          ) : (
            <>
              <p className={cx("mb-3 text-sm text-secundario transition-opacity", isFetching && "opacity-50")}>
                {resultados.length} resultado{resultados.length > 1 && "s"}
                {filtros.texto && (
                  <>
                    {" "}
                    para <strong className="text-titulo">“{filtros.texto}”</strong>
                  </>
                )}
              </p>
              <div className={cx("grid grid-cols-2 gap-x-3 gap-y-5 transition-opacity sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5", isFetching && "opacity-60")}>
                {resultados.map((p, i) => (
                  <CardProduto key={p.id} p={p} prioridade={i < 4} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <Sheet
        aberto={sheet}
        aoFechar={() => setSheet(false)}
        titulo="Filtros"
        rodape={
          <div className="flex gap-3">
            <Botao variante="contorno" onClick={limpar} className="flex-1">
              Limpar
            </Botao>
            <Botao onClick={() => setSheet(false)} className="flex-[2]">
              Ver {resultados?.length ?? 0} resultado{resultados?.length === 1 ? "" : "s"}
            </Botao>
          </div>
        }
      >
        {painel}
      </Sheet>
    </div>
  );
}

function SemBusca({ recentes, aoEscolher, aoLimpar }: { recentes: string[]; aoEscolher: (t: string) => void; aoLimpar: () => void }) {
  return (
    <div className="pt-2">
      {recentes.length > 0 && (
        <section className="mb-8">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold">Buscas recentes</h2>
            <button type="button" onClick={aoLimpar} className="text-sm font-bold text-primaria-texto">
              Limpar
            </button>
          </div>
          <ul>
            {recentes.map((r) => (
              <li key={r}>
                <button type="button" onClick={() => aoEscolher(r)} className="flex w-full items-center gap-3 py-3 text-left text-[15px] text-texto hover:text-titulo">
                  <Clock className="size-5 text-secundario" /> {r}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2 className="mb-3 text-base font-bold">Mais buscados no campus</h2>
      <div className="flex flex-wrap gap-2">
        {SUGESTOES.map((s) => (
          <Chip key={s} onClick={() => aoEscolher(s)}>
            {s}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function GrupoFiltro({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-b border-borda py-5 first:pt-1 last:border-none">
      <legend className="mb-3 text-[15px] font-bold text-titulo">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function PainelFiltros({
  filtros,
  atualizar,
  vendedores,
}: {
  filtros: FiltrosBusca;
  atualizar: (f: Partial<FiltrosBusca>) => void;
  vendedores: UsuarioPublico[];
}) {
  const cats = [
    ...(filtros.tipo !== TipoProduto.ITEM ? Object.values(CategoriaAlimento).map((c) => ({ v: c as string, r: ROTULO_CATEGORIA_ALIMENTO[c] })) : []),
    ...(filtros.tipo !== TipoProduto.ALIMENTO ? Object.values(CategoriaItem).map((c) => ({ v: c as string, r: ROTULO_CATEGORIA_ITEM[c] })) : []),
  ];
  const sel = filtros.categorias ?? [];
  const alternar = (c: string) => atualizar({ categorias: sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c] });

  return (
    <div>
      <GrupoFiltro titulo="Ordenar por">
        <div className="flex flex-wrap gap-2">
          {ORDENS.map((o) => (
            <Chip key={o.valor} ativo={filtros.ordenarPor === o.valor} onClick={() => atualizar({ ordenarPor: o.valor })}>
              {o.rotulo}
            </Chip>
          ))}
        </div>
      </GrupoFiltro>
      <GrupoFiltro titulo="Categoria">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <Chip key={c.v} ativo={sel.includes(c.v)} onClick={() => alternar(c.v)}>
              {c.r}
            </Chip>
          ))}
        </div>
      </GrupoFiltro>
      <GrupoFiltro titulo="Faixa de preço">
        <div className="flex flex-wrap gap-2">
          {FAIXAS.map((f) => {
            const ativo = filtros.precoMin === f.min && filtros.precoMax === f.max;
            return (
              <Chip key={f.rotulo} ativo={ativo} onClick={() => (ativo ? atualizar({ precoMin: undefined, precoMax: undefined }) : atualizar({ precoMin: f.min, precoMax: f.max }))}>
                {f.rotulo}
              </Chip>
            );
          })}
        </div>
      </GrupoFiltro>
      <GrupoFiltro titulo="Vendedor">
        <div className="flex flex-wrap gap-2">
          {vendedores.map((v) => (
            <Chip key={v.id} ativo={filtros.vendedorId === v.id} onClick={() => atualizar({ vendedorId: filtros.vendedorId === v.id ? undefined : v.id })}>
              {v.perfilVendedor?.nomeLoja ?? v.nome}
            </Chip>
          ))}
        </div>
      </GrupoFiltro>
      <GrupoFiltro titulo="Disponibilidade">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block text-[15px] font-semibold text-titulo">Disponível agora</span>
            <span className="text-[13px] text-secundario">Vendedor com ponto de venda ativo neste momento</span>
          </span>
          <Interruptor ativo={!!filtros.disponivelAgora} onChange={(v) => atualizar({ disponivelAgora: v })} rotulo="Disponível agora" />
        </label>
      </GrupoFiltro>
    </div>
  );
}
