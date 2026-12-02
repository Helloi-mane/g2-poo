import { Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { emojiDe } from "../../componentes/dominio/Cards";
import { TopBar } from "../../componentes/layout/Shell";
import { Badge, Chip, EstadoVazio, Imagem, Skeleton, Stepper } from "../../componentes/ui/Basicos";
import { Botao, BotaoIcone, BotaoLink } from "../../componentes/ui/Botao";
import { Sheet } from "../../componentes/ui/Sheet";
import { ROTULO_STATUS_PRODUTO, StatusProduto, TipoProduto } from "../../dominio/enums";
import type { Produto } from "../../dominio/tipos";
import { useAjustarEstoque, useMeusProdutos, usePausarProduto, useReativarProduto, useRemoverProduto } from "../../hooks/dados";
import { cx, reais } from "../../utils/formato";

type Filtro = "TODOS" | StatusProduto;
const TOM = { ATIVO: "verde", PAUSADO: "cinza", ESGOTADO: "vermelho", REMOVIDO: "cinza" } as const;

export default function MeusProdutos() {
  const { data, isPending } = useMeusProdutos();
  const [filtro, setFiltro] = useState<Filtro>("TODOS");
  const [remover, setRemover] = useState<Produto>();
  const removerM = useRemoverProduto();
  const lista = data?.filter((p) => filtro === "TODOS" || p.status === filtro) ?? [];
  const contar = (s: StatusProduto) => data?.filter((p) => p.status === s).length ?? 0;

  return (
    <div className="lg:pt-2">
      <TopBar
        titulo="Produtos e estoque"
        voltarPara="/minha-loja"
        acoes={
          <div className="hidden lg:block">
            <BotaoLink to="/minha-loja/produtos/novo" tamanho="sm" icone={<Plus className="size-4" />}>
              Novo produto
            </BotaoLink>
          </div>
        }
      />
      <div className="sem-scrollbar flex gap-2 overflow-x-auto px-4 py-3 lg:px-0">
        <Chip ativo={filtro === "TODOS"} onClick={() => setFiltro("TODOS")}>
          Todos ({data?.length ?? 0})
        </Chip>
        {[StatusProduto.ATIVO, StatusProduto.ESGOTADO, StatusProduto.PAUSADO].map((s) => (
          <Chip key={s} ativo={filtro === s} onClick={() => setFiltro(s)}>
            {ROTULO_STATUS_PRODUTO[s]}s ({contar(s)})
          </Chip>
        ))}
      </div>

      <div className="px-4 pb-28 lg:px-0 lg:pb-10">
        {isPending ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : lista.length === 0 ? (
          <EstadoVazio
            emoji="📦"
            titulo={filtro === "TODOS" ? "Você ainda não tem produtos" : "Nenhum produto aqui"}
            texto="Publique seu primeiro produto com foto, preço e estoque."
            acao={<BotaoLink to="/minha-loja/produtos/novo">Novo produto</BotaoLink>}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {lista.map((p) => (
              <ItemProduto key={p.id} p={p} aoRemover={() => setRemover(p)} />
            ))}
          </ul>
        )}
      </div>

      <Link
        to="/minha-loja/produtos/novo"
        aria-label="Novo produto"
        className="pressionavel fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-30 flex h-14 items-center gap-2 rounded-full bg-primaria pr-5 pl-4 font-bold text-white shadow-sheet lg:hidden"
      >
        <Plus className="size-6" /> Novo
      </Link>

      <Sheet
        aberto={!!remover}
        aoFechar={() => setRemover(undefined)}
        titulo="Remover produto?"
        rodape={
          <div className="flex gap-3">
            <Botao variante="contorno" className="flex-1" onClick={() => setRemover(undefined)}>
              Cancelar
            </Botao>
            <Botao
              className="flex-1"
              carregando={removerM.isPending}
              onClick={async () => {
                if (remover) await removerM.mutateAsync(remover.id);
                setRemover(undefined);
              }}
            >
              Remover
            </Botao>
          </div>
        }
      >
        <p className="text-[15px] text-secundario">
          “{remover?.titulo}” deixará de aparecer para os clientes. Reservas já feitas continuam valendo. Se quiser só tirar do ar por um tempo, use <strong>Pausar</strong>.
        </p>
      </Sheet>
    </div>
  );
}

function ItemProduto({ p, aoRemover }: { p: Produto; aoRemover: () => void }) {
  const estoque = useAjustarEstoque();
  const pausar = usePausarProduto();
  const reativar = useReativarProduto();
  const pausado = p.status === StatusProduto.PAUSADO;
  return (
    <li className={cx("rounded-card border border-borda bg-white p-3", pausado && "bg-superficie")}>
      <div className="flex gap-3">
        <Link to={`/produto/${p.id}`} className="shrink-0">
          <Imagem src={p.fotoUrl} alt="" emoji={emojiDe(p)} className={cx("size-20 rounded-campo", (pausado || p.estoque === 0) && "opacity-60 grayscale")} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 text-[15px] leading-snug font-semibold text-titulo">{p.titulo}</p>
            <Badge tom={TOM[p.status]}>{ROTULO_STATUS_PRODUTO[p.status]}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-secundario">
            {reais(p.preco)} · {p.tipo === TipoProduto.ALIMENTO ? "Fomes" : "Outros"}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-borda pt-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-secundario">Estoque</span>
          <Stepper tamanho="sm" min={0} max={999} valor={p.estoque} rotulo={`Estoque de ${p.titulo}`} onChange={(v) => estoque.mutate({ id: p.id, delta: v - p.estoque })} />
        </div>
        <div className="flex gap-1">
          <BotaoIcone rotulo={pausado ? "Reativar" : "Pausar"} variante="transparente" onClick={() => (pausado ? reativar.mutate(p.id) : pausar.mutate(p.id))} disabled={pausar.isPending || reativar.isPending}>
            {pausado ? <Play className="size-5 text-sucesso" /> : <Pause className="size-5" />}
          </BotaoIcone>
          <Link to={`/minha-loja/produtos/${p.id}/editar`} aria-label="Editar" title="Editar" className="flex size-10 items-center justify-center rounded-full hover:bg-superficie-2">
            <Pencil className="size-5" />
          </Link>
          <BotaoIcone rotulo="Remover" variante="transparente" onClick={aoRemover}>
            <Trash2 className="size-5 text-primaria" />
          </BotaoIcone>
        </div>
      </div>
    </li>
  );
}
