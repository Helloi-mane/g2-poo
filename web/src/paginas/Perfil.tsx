import { useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChevronRight,
  ClipboardList,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  RotateCcw,
  ScrollText,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Logo } from "../componentes/layout/Shell";
import { Avatar } from "../componentes/ui/Basicos";
import { Botao } from "../componentes/ui/Botao";
import { AreaTexto, Campo } from "../componentes/ui/Campos";
import { Sheet } from "../componentes/ui/Sheet";
import { useAtivarVendedor, useResumoLoja, useSair, useSessao } from "../hooks/dados";
import { resetarMock } from "../mock/servicosMock";
import { usandoMock } from "../servicos";
import { cx, primeiroNome } from "../utils/formato";

export default function Perfil() {
  const { data: u } = useSessao();
  const [params, setParams] = useSearchParams();
  const ativarAberto = params.get("ativar") === "1" && !u?.perfilVendedor;
  const [regras, setRegras] = useState(false);
  const sair = useSair();
  const navigate = useNavigate();
  const qc = useQueryClient();
  if (!u) return null;

  return (
    <div className="lg:mx-auto lg:max-w-3xl lg:pt-6">
      <header className="flex items-center gap-4 px-4 pt-[max(20px,env(safe-area-inset-top))] lg:px-0 lg:pt-0">
        <Avatar nome={u.nome} url={u.fotoUrl} tamanho={72} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">{u.nome}</h1>
          <p className="truncate text-sm text-secundario">{u.curso}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-info">
            <BadgeCheck className="size-4" /> Aluno(a) verificado(a) Unifesp
          </p>
        </div>
      </header>

      <div className="mx-4 mt-5 grid grid-cols-3 divide-x divide-borda rounded-card border border-borda py-3 text-center lg:mx-0">
        <Estat valor={u.numeroDeCompras} rotulo="Compras" />
        <Estat valor={u.numeroDeVendas} rotulo="Vendas" />
        <Estat valor={u.perfilVendedor?.pontosDeVenda.length ?? 0} rotulo="Pontos" />
      </div>

      {u.perfilVendedor ? (
        <PainelVendedorResumo nomeLoja={u.perfilVendedor.nomeLoja} />
      ) : (
        <button
          type="button"
          onClick={() => setParams({ ativar: "1" })}
          className="pressionavel relative mx-4 mt-5 flex w-[calc(100%-2rem)] items-center gap-4 overflow-hidden rounded-2xl bg-primaria p-5 text-left text-white lg:mx-0 lg:w-full"
        >
          <span className="absolute -top-8 -right-8 size-32 rounded-full bg-white/10" aria-hidden />
          <span className="text-5xl" aria-hidden>
            🏪
          </span>
          <span className="relative flex-1">
            <span className="block text-lg font-extrabold">Quero vender no campus</span>
            <span className="block text-sm text-white/90">Ative seu perfil de vendedor. É grátis e leva 30 segundos.</span>
          </span>
          <ChevronRight className="relative size-6" />
        </button>
      )}

      <nav className="mt-6 px-4 lg:px-0" aria-label="Conta">
        <h2 className="mb-1 text-sm font-bold tracking-wide text-secundario uppercase">Conta</h2>
        <ItemMenu para="/perfil/editar" Icone={Pencil} texto="Editar perfil" detalhe={u.email} />
        <ItemMenu para="/perfil/editar" Icone={MapPin} texto="Campus" detalhe={`Unifesp · ${u.campus}`} />
        <ItemMenu para="/reservas" Icone={ClipboardList} texto="Minhas reservas" />
        <ItemMenu para="/conversas" Icone={MessageCircle} texto="Conversas" />
        <h2 className="mt-6 mb-1 text-sm font-bold tracking-wide text-secundario uppercase">Ajuda</h2>
        <ItemMenu onClick={() => setRegras(true)} Icone={ScrollText} texto="Regras da comunidade" />
        {usandoMock && (
        <ItemMenu
          onClick={() => {
            resetarMock();
            qc.clear();
            navigate("/entrar", { replace: true });
            window.location.reload();
          }}
          Icone={RotateCcw}
          texto="Restaurar dados de demonstração"
          detalhe="Apaga o que foi feito neste navegador"
        />
        )}
        <ItemMenu
          onClick={() => sair.mutate(undefined, { onSuccess: () => navigate("/entrar", { replace: true }) })}
          Icone={LogOut}
          texto="Sair"
          perigo
        />
      </nav>

      <footer className="py-10 text-center">
        <Logo className="text-xl opacity-30" />
        <p className="mt-1 text-xs text-secundario">Versão 0.1 · projeto de POO — Unifesp</p>
      </footer>

      <AtivarVendedor aberto={ativarAberto} aoFechar={() => setParams({}, { replace: true })} nome={u.nome} />

      <Sheet aberto={regras} aoFechar={() => setRegras(false)} titulo="Regras da comunidade">
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-[15px] text-texto">
          <li>Só entra quem tem e-mail @unifesp.br confirmado.</li>
          <li>Todo produto precisa de foto e preço; o estoque nunca fica negativo.</li>
          <li>Pagamento e entrega acontecem presencialmente, no ponto de retirada.</li>
          <li>Reservas sem resposta em 2 horas expiram e o estoque volta.</li>
          <li>Ninguém reserva o próprio produto.</li>
          <li>Seu e-mail nunca aparece para outros usuários: o contato é pelo chat.</li>
        </ol>
      </Sheet>
    </div>
  );
}

function Estat({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <div>
      <p className="text-xl font-extrabold text-titulo">{valor}</p>
      <p className="text-xs text-secundario">{rotulo}</p>
    </div>
  );
}

function ItemMenu({
  para,
  onClick,
  Icone,
  texto,
  detalhe,
  perigo,
}: {
  para?: string;
  onClick?: () => void;
  Icone: LucideIcon;
  texto: string;
  detalhe?: ReactNode;
  perigo?: boolean;
}) {
  const conteudo = (
    <>
      <Icone className={cx("size-[22px] shrink-0", perigo ? "text-primaria" : "text-titulo")} />
      <span className="min-w-0 flex-1">
        <span className={cx("block text-[15px] font-semibold", perigo ? "text-primaria-texto" : "text-titulo")}>{texto}</span>
        {detalhe && <span className="block truncate text-[13px] text-secundario">{detalhe}</span>}
      </span>
      {!perigo && <ChevronRight className="size-5 shrink-0 text-desabilitado" />}
    </>
  );
  const classe = "flex w-full items-center gap-4 border-b border-borda py-3.5 text-left transition-colors hover:bg-superficie/60 lg:px-2";
  return para ? (
    <Link to={para} className={classe}>
      {conteudo}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classe}>
      {conteudo}
    </button>
  );
}

function PainelVendedorResumo({ nomeLoja }: { nomeLoja: string }) {
  const { data: r } = useResumoLoja();
  return (
    <section className="mx-4 mt-5 overflow-hidden rounded-2xl border border-borda lg:mx-0">
      <Link to="/minha-loja" className="flex items-center gap-3 bg-titulo p-4 text-white">
        <Store className="size-6" />
        <span className="flex-1">
          <span className="block text-xs text-white/70">Minha loja</span>
          <span className="block font-extrabold">{nomeLoja}</span>
        </span>
        <ChevronRight className="size-5" />
      </Link>
      <div className="grid grid-cols-3 divide-x divide-borda">
        <Link to="/minha-loja/reservas" className="relative p-3 text-center hover:bg-superficie">
          <p className="text-lg font-extrabold text-titulo">{r?.reservasPendentes ?? "–"}</p>
          <p className="text-xs text-secundario">Pendentes</p>
          {!!r?.reservasPendentes && <span className="absolute top-3 right-3 size-2 rounded-full bg-primaria" />}
        </Link>
        <Link to="/minha-loja/produtos" className="p-3 text-center hover:bg-superficie">
          <p className="text-lg font-extrabold text-titulo">{r?.produtosAtivos ?? "–"}</p>
          <p className="text-xs text-secundario">Ativos</p>
        </Link>
        <Link to="/minha-loja/produtos/novo" className="flex flex-col items-center justify-center p-3 text-center text-primaria-texto hover:bg-superficie">
          <Package className="size-5" />
          <p className="text-xs font-bold">Novo produto</p>
        </Link>
      </div>
    </section>
  );
}

function AtivarVendedor({ aberto, aoFechar, nome }: { aberto: boolean; aoFechar: () => void; nome: string }) {
  const ativar = useAtivarVendedor();
  const navigate = useNavigate();
  const [nomeLoja, setNomeLoja] = useState(`Loja d${nome.trim().endsWith("a") ? "a" : "o"} ${primeiroNome(nome)}`);
  const [bio, setBio] = useState("");
  return (
    <Sheet
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Ativar perfil de vendedor"
      rodape={
        <Botao
          bloco
          tamanho="lg"
          disabled={nomeLoja.trim().length < 3}
          carregando={ativar.isPending}
          onClick={async () => {
            await ativar.mutateAsync({ nomeLoja, bio: bio || undefined });
            navigate("/minha-loja/pontos?primeiro=1", { replace: true });
          }}
        >
          Ativar e criar ponto de venda
        </Botao>
      }
    >
      <p className="mb-5 text-[15px] text-secundario">
        Você continua podendo comprar normalmente. Depois de ativar, cadastre onde e quando vai vender no campus.
      </p>
      <div className="flex flex-col gap-4">
        <Campo rotulo="Nome da loja" value={nomeLoja} onChange={(e) => setNomeLoja(e.target.value)} maxLength={40} />
        <AreaTexto rotulo="Descrição (opcional)" placeholder="O que você vende? Tem encomenda?" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} />
      </div>
    </Sheet>
  );
}
