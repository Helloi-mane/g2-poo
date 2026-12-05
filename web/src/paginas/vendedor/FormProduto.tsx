import { Camera, ImagePlus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { BarraAcao, TopBar } from "../../componentes/layout/Shell";
import { Chip, Imagem, Interruptor, Segmentado, Skeleton, Stepper } from "../../componentes/ui/Basicos";
import { Botao } from "../../componentes/ui/Botao";
import { AreaTexto, Campo } from "../../componentes/ui/Campos";
import {
  CategoriaAlimento,
  CategoriaItem,
  CondicaoItem,
  EMOJI_CATEGORIA_ALIMENTO,
  EMOJI_CATEGORIA_ITEM,
  ROTULO_CATEGORIA_ALIMENTO,
  ROTULO_CATEGORIA_ITEM,
  ROTULO_CONDICAO,
  TipoProduto,
} from "../../dominio/enums";
import type { DadosProduto } from "../../dominio/tipos";
import { useCriarProduto, useEditarProduto, useMeusProdutos } from "../../hooks/dados";
import { cx, reais } from "../../utils/formato";
import { lerFoto } from "../../utils/foto";

const ALERGENICOS = ["glúten", "leite", "ovo", "amendoim", "castanhas", "soja", "crustáceos", "gergelim"];

interface Estado {
  tipo: TipoProduto;
  titulo: string;
  descricao: string;
  fotoUrl: string;
  preco: string;
  estoque: number;
  categoria: string;
  feitoNoDia: boolean;
  alergenicos: string[];
  condicao: CondicaoItem;
  horaInicio: string;
  horaFim: string;
}

const VAZIO: Estado = {
  tipo: TipoProduto.ALIMENTO,
  titulo: "",
  descricao: "",
  fotoUrl: "",
  preco: "",
  estoque: 10,
  categoria: CategoriaAlimento.DOCE,
  feitoNoDia: true,
  alergenicos: [],
  condicao: CondicaoItem.USADO,
  horaInicio: "08:00",
  horaFim: "18:00",
};

type Erros = Partial<Record<"titulo" | "fotoUrl" | "preco" | "descricao" | "horario", string>>;

function validar(e: Estado): Erros {
  const erros: Erros = {};
  if (e.titulo.trim().length < 3) erros.titulo = "Dê um nome ao produto (mín. 3 letras)";
  if (!e.fotoUrl) erros.fotoUrl = "A foto é obrigatória";
  const preco = Number(e.preco.replace(",", "."));
  if (!(preco > 0)) erros.preco = "O preço precisa ser maior que zero";
  if (e.descricao.trim().length < 10) erros.descricao = "Descreva em pelo menos 10 caracteres";
  // "HH:MM" compara certo como texto
  if (!e.horaInicio || !e.horaFim || e.horaFim <= e.horaInicio) erros.horario = "O fim precisa ser depois do início";
  return erros;
}

export default function FormProduto() {
  const { id } = useParams();
  const editando = !!id;
  const { data: meus, isPending } = useMeusProdutos();
  const existente = meus?.find((p) => p.id === id);
  const navigate = useNavigate();
  const criar = useCriarProduto();
  const editar = useEditarProduto();

  const [e, setE] = useState<Estado>(VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    if (!existente) return;
    setE({
      tipo: existente.tipo,
      titulo: existente.titulo,
      descricao: existente.descricao,
      fotoUrl: existente.fotoUrl,
      preco: String(existente.preco).replace(".", ","),
      estoque: existente.estoque,
      categoria: existente.categoria,
      feitoNoDia: existente.tipo === TipoProduto.ALIMENTO ? existente.feitoNoDia : true,
      alergenicos: existente.tipo === TipoProduto.ALIMENTO ? (existente.alergenicos ?? []) : [],
      condicao: existente.tipo === TipoProduto.ITEM ? existente.condicao : CondicaoItem.USADO,
      horaInicio: existente.horaInicio ?? VAZIO.horaInicio,
      horaFim: existente.horaFim ?? VAZIO.horaFim,
    });
  }, [existente]);

  const mudar = <K extends keyof Estado>(k: K, v: Estado[K]) => {
    const novo = { ...e, [k]: v };
    setE(novo);
    if (tentou) setErros(validar(novo));
  };

  const trocarTipo = (tipo: TipoProduto) =>
    setE((x) => ({
      ...x,
      tipo,
      categoria: tipo === TipoProduto.ALIMENTO ? CategoriaAlimento.DOCE : CategoriaItem.LIVROS,
      estoque: tipo === TipoProduto.ITEM ? 1 : x.estoque, // Outros: única unidade por padrão
    }));

  const salvar = async () => {
    setTentou(true);
    const v = validar(e);
    setErros(v);
    if (Object.keys(v).length) {
      document.querySelector("[aria-invalid=true]")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const base = {
      titulo: e.titulo.trim(),
      descricao: e.descricao.trim(),
      fotoUrl: e.fotoUrl,
      preco: Math.round(Number(e.preco.replace(",", ".")) * 100) / 100,
      estoque: e.estoque,
      horaInicio: e.horaInicio,
      horaFim: e.horaFim,
    };
    const dados: DadosProduto =
      e.tipo === TipoProduto.ALIMENTO
        ? { ...base, tipo: TipoProduto.ALIMENTO, categoria: e.categoria as CategoriaAlimento, feitoNoDia: e.feitoNoDia, alergenicos: e.alergenicos }
        : { ...base, tipo: TipoProduto.ITEM, categoria: e.categoria as CategoriaItem, condicao: e.condicao };
    if (editando && id) await editar.mutateAsync({ id, dados });
    else await criar.mutateAsync(dados);
    navigate("/minha-loja/produtos", { replace: true });
  };

  if (editando && isPending)
    return (
      <>
        <TopBar titulo="Editar produto" voltarPara="/minha-loja/produtos" />
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="aspect-[4/3]" />
          <Skeleton className="h-12" />
        </div>
      </>
    );

  const alimento = e.tipo === TipoProduto.ALIMENTO;
  const categorias = alimento
    ? Object.values(CategoriaAlimento).map((c) => ({ v: c as string, r: ROTULO_CATEGORIA_ALIMENTO[c], em: EMOJI_CATEGORIA_ALIMENTO[c] }))
    : Object.values(CategoriaItem).map((c) => ({ v: c as string, r: ROTULO_CATEGORIA_ITEM[c], em: EMOJI_CATEGORIA_ITEM[c] }));

  return (
    <div className="lg:mx-auto lg:max-w-4xl">
      <TopBar titulo={editando ? "Editar produto" : "Novo produto"} voltarPara="/minha-loja/produtos" />

      <div className="pb-32 lg:grid lg:grid-cols-[320px_1fr] lg:gap-10 lg:pt-4 lg:pb-0">
        {/* Foto */}
        <div className="px-4 pt-4 lg:sticky lg:top-40 lg:self-start lg:px-0 lg:pt-0">
          <CampoFoto url={e.fotoUrl} erro={erros.fotoUrl} onChange={(u) => mudar("fotoUrl", u)} />
          {e.fotoUrl && e.titulo && (
            <div className="mt-4 hidden rounded-card border border-borda p-3 lg:block">
              <p className="text-xs font-bold tracking-wide text-secundario uppercase">Prévia</p>
              <p className="mt-1 font-bold text-titulo">{e.preco ? reais(Number(e.preco.replace(",", ".")) || 0) : "R$ –"}</p>
              <p className="text-sm text-texto">{e.titulo}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6 px-4 pt-6 lg:px-0 lg:pt-0">
          {!editando && (
            <Grupo titulo="Onde vai aparecer">
              <Segmentado
                rotulo="Tipo"
                valor={e.tipo}
                onChange={trocarTipo}
                opcoes={[
                  { valor: TipoProduto.ALIMENTO, rotulo: "🍔 Fomes" },
                  { valor: TipoProduto.ITEM, rotulo: "📦 Outros" },
                ]}
              />
              <p className="mt-2 text-[13px] text-secundario">
                {alimento ? "Comidas e bebidas: clientes reservam e retiram no seu ponto de venda." : "Desapegos e serviços: sem reserva, o cliente fala com você pelo chat."}
              </p>
            </Grupo>
          )}

          <Campo rotulo="Título" placeholder={alimento ? "Ex.: Brownie de chocolate" : "Ex.: Livro de Cálculo I"} maxLength={60} value={e.titulo} erro={erros.titulo} onChange={(x) => mudar("titulo", x.target.value)} />
          <AreaTexto rotulo="Descrição" placeholder={alimento ? "Tamanho, sabor, ingredientes principais..." : "Estado de conservação, detalhes, o que acompanha..."} maxLength={300} value={e.descricao} erro={erros.descricao} onChange={(x) => mudar("descricao", x.target.value)} />

          <div className="grid grid-cols-2 gap-4">
            <Campo rotulo="Preço" inputMode="decimal" placeholder="0,00" value={e.preco} erro={erros.preco} onChange={(x) => mudar("preco", x.target.value.replace(/[^\d,.]/g, ""))} icone={<span className="text-[15px] font-semibold">R$</span>} />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-titulo">Estoque</span>
              <Stepper valor={e.estoque} min={0} max={999} onChange={(v) => mudar("estoque", v)} rotulo="Estoque" />
            </div>
          </div>

          <Grupo titulo="Horário de venda">
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Das" type="time" value={e.horaInicio} erro={erros.horario} onChange={(x) => mudar("horaInicio", x.target.value)} />
              <Campo rotulo="Até" type="time" value={e.horaFim} onChange={(x) => mudar("horaFim", x.target.value)} />
            </div>
            <p className="mt-1.5 text-[13px] text-secundario">Fora desse horário o produto some do “disponível agora”.</p>
          </Grupo>

          <Grupo titulo="Categoria">
            <div className="flex flex-wrap gap-2">
              {categorias.map((c) => (
                <Chip key={c.v} ativo={e.categoria === c.v} onClick={() => mudar("categoria", c.v)}>
                  <span aria-hidden>{c.em}</span> {c.r}
                </Chip>
              ))}
            </div>
          </Grupo>

          {alimento ? (
            <>
              <label className="flex items-center justify-between gap-4 rounded-card border border-borda p-4">
                <span>
                  <span className="block font-semibold text-titulo">Feito no dia</span>
                  <span className="text-[13px] text-secundario">Mostra o selo “Feito hoje” para os clientes</span>
                </span>
                <Interruptor ativo={e.feitoNoDia} onChange={(v) => mudar("feitoNoDia", v)} rotulo="Feito no dia" />
              </label>
              <Grupo titulo="Alergênicos (opcional)">
                <div className="flex flex-wrap gap-2">
                  {ALERGENICOS.map((a) => (
                    <Chip key={a} ativo={e.alergenicos.includes(a)} onClick={() => mudar("alergenicos", e.alergenicos.includes(a) ? e.alergenicos.filter((x) => x !== a) : [...e.alergenicos, a])}>
                      {a}
                    </Chip>
                  ))}
                </div>
              </Grupo>
            </>
          ) : (
            <Grupo titulo="Condição">
              <div className="flex gap-2">
                {Object.values(CondicaoItem).map((c) => (
                  <Chip key={c} ativo={e.condicao === c} onClick={() => mudar("condicao", c)}>
                    {ROTULO_CONDICAO[c]}
                  </Chip>
                ))}
              </div>
            </Grupo>
          )}

          <BarraAcao className="lg:mt-2 lg:mb-10">
            <Botao bloco tamanho="lg" onClick={salvar} carregando={criar.isPending || editar.isPending}>
              {editando ? "Salvar alterações" : "Publicar produto"}
            </Botao>
          </BarraAcao>
        </div>
      </div>
    </div>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-semibold text-titulo">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function CampoFoto({ url, erro, onChange }: { url: string; erro?: string; onChange: (u: string) => void }) {
  const [erroArquivo, setErroArquivo] = useState<string>();
  const [lendo, setLendo] = useState(false);
  const msg = erroArquivo ?? erro;
  return (
    <div>
      <label
        aria-invalid={!!msg || undefined}
        className={cx(
          "group relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-colors lg:aspect-square",
          msg ? "border-primaria bg-primaria-suave/40" : url ? "border-transparent" : "border-borda-forte bg-superficie hover:border-titulo",
        )}
      >
        {url ? (
          <>
            <Imagem src={url} alt="Foto do produto" className="absolute inset-0 size-full" />
            <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-sm font-bold text-titulo shadow-card">
              <Camera className="size-4" /> Trocar foto
            </span>
          </>
        ) : (
          <>
            <span className="flex size-14 items-center justify-center rounded-full bg-white text-primaria shadow-card">
              <ImagePlus className="size-7" />
            </span>
            <span className="mt-3 font-bold text-titulo">{lendo ? "Processando..." : "Adicionar foto"}</span>
            <span className="text-[13px] text-secundario">JPG, PNG ou WEBP · até 5 MB</span>
          </>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={async (ev) => {
            const f = ev.target.files?.[0];
            if (!f) return;
            setLendo(true);
            const r = await lerFoto(f);
            setLendo(false);
            if ("erro" in r) setErroArquivo(r.erro);
            else {
              setErroArquivo(undefined);
              onChange(r.url);
            }
          }}
        />
      </label>
      {msg && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-primaria-texto">
          {msg}
        </p>
      )}
    </div>
  );
}
