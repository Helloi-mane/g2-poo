import { ChevronLeft, House, MapPin, MessageCircle, ReceiptText, Search, Store, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useNaoLidas, useSessao } from "../../hooks/dados";
import { cx, primeiroNome } from "../../utils/formato";
import { Avatar } from "../ui/Basicos";
import { BotaoIcone } from "../ui/Botao";

export function Logo({ className, claro }: { className?: string; claro?: boolean }) {
  return (
    <span className={cx("inline-flex items-baseline font-extrabold tracking-[-0.04em] select-none", claro ? "text-white" : "text-primaria", className)}>
      unifood
      <span className={cx("ml-0.5 inline-block size-[0.22em] rounded-full", claro ? "bg-white" : "bg-primaria")} />
    </span>
  );
}

const ABAS = [
  { para: "/", rotulo: "Início", Icone: House, fim: true },
  { para: "/busca", rotulo: "Busca", Icone: Search },
  { para: "/reservas", rotulo: "Reservas", Icone: ReceiptText },
  { para: "/conversas", rotulo: "Conversas", Icone: MessageCircle },
  { para: "/perfil", rotulo: "Perfil", Icone: UserRound },
] as const;

/** Rotas que têm barra de ação própria no rodapé e escondem a tab bar no celular. */
const SEM_TAB_BAR = [/^\/produto\//, /^\/reservas\/.+/, /^\/minha-loja\/reservas\/.+/, /^\/conversas\/.+/, /^\/minha-loja\/produtos\/(novo|.+\/editar)/, /^\/perfil\/editar/];

export function AppShell() {
  const { pathname } = useLocation();
  const { data: usuario } = useSessao();
  const { data: naoLidas = 0 } = useNaoLidas(!!usuario);
  const semTabBar = SEM_TAB_BAR.some((r) => r.test(pathname));

  return (
    <div className="min-h-dvh bg-fundo">
      <HeaderDesktop naoLidas={naoLidas} />
      <main className={cx("mx-auto w-full max-w-6xl lg:px-8 lg:pb-16", semTabBar ? "pb-0" : "pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-16")}>
        <Outlet />
      </main>
      {!semTabBar && (
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-borda bg-white/95 pb-seguro backdrop-blur lg:hidden"
        >
          <ul className="mx-auto flex h-16 max-w-xl">
            {ABAS.map(({ para, rotulo, Icone, ...r }) => (
              <li key={para} className="flex-1">
                <NavLink
                  to={para}
                  end={"fim" in r}
                  className={({ isActive }) =>
                    cx(
                      "pressionavel flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                      isActive ? "text-titulo" : "text-secundario",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="relative">
                        <Icone className="size-6" strokeWidth={isActive ? 2.4 : 1.8} />
                        {para === "/conversas" && naoLidas > 0 && (
                          <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-primaria px-1 text-[10px] font-bold text-white">
                            {naoLidas > 9 ? "9+" : naoLidas}
                          </span>
                        )}
                      </span>
                      {rotulo}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

function HeaderDesktop({ naoLidas }: { naoLidas: number }) {
  const { data: usuario } = useSessao();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-40 hidden border-b border-borda bg-white/95 backdrop-blur lg:block">
      <div className="mx-auto flex h-[72px] max-w-6xl items-center gap-8 px-8">
        <Link to="/" aria-label="Unifood — início">
          <Logo className="text-[28px]" />
        </Link>
        <nav aria-label="Navegação principal" className="flex items-center gap-1">
          {ABAS.filter((a) => a.para !== "/perfil" && a.para !== "/busca").map(({ para, rotulo, ...r }) => (
            <NavLink
              key={para}
              to={para}
              end={"fim" in r}
              className={({ isActive }) =>
                cx(
                  "relative rounded-full px-3.5 py-2 text-[15px] font-semibold transition-colors",
                  isActive ? "text-primaria-texto" : "text-secundario hover:text-titulo",
                )
              }
            >
              {rotulo}
              {para === "/conversas" && naoLidas > 0 && (
                <span className="ml-1.5 rounded-full bg-primaria px-1.5 py-0.5 text-[11px] font-bold text-white">{naoLidas}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <form
          role="search"
          className="flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get("q")?.toString() ?? "";
            navigate(`/busca?q=${encodeURIComponent(q)}`);
          }}
        >
          <label className="flex h-11 items-center gap-2.5 rounded-full bg-superficie-2 px-4 text-secundario focus-within:ring-2 focus-within:ring-titulo">
            <Search className="size-5 text-primaria" />
            <input name="q" placeholder="Buscar brownie, marmita, livro..." className="w-full bg-transparent text-[15px] text-titulo outline-none placeholder:text-secundario" />
          </label>
        </form>
        {usuario?.perfilVendedor && (
          <Link to="/minha-loja" className="flex items-center gap-2 text-[15px] font-semibold text-titulo hover:text-primaria-texto">
            <Store className="size-5" /> Minha loja
          </Link>
        )}
        {usuario && (
          <Link to="/perfil" className="flex items-center gap-2.5 rounded-full py-1 pr-3 pl-1 hover:bg-superficie">
            <Avatar nome={usuario.nome} url={usuario.fotoUrl} tamanho={36} />
            <span className="text-[15px] font-semibold text-titulo">{primeiroNome(usuario.nome)}</span>
          </Link>
        )}
      </div>
    </header>
  );
}

/** Barra superior das telas internas (voltar + título + ações). */
export function TopBar({
  titulo,
  subtitulo,
  voltarPara,
  acoes,
  transparente,
  className,
}: {
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  voltarPara?: string;
  acoes?: ReactNode;
  transparente?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const voltar = () => {
    if (voltarPara) navigate(voltarPara);
    else if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };
  return (
    <div
      className={cx(
        "sticky top-0 z-30 flex min-h-14 items-center gap-2 px-2 pt-seguro lg:top-[72px] lg:px-0",
        transparente ? "bg-transparent" : "border-b border-borda bg-white/95 backdrop-blur lg:border-none lg:bg-fundo",
        className,
      )}
    >
      <BotaoIcone rotulo="Voltar" variante={transparente ? "clara" : "transparente"} onClick={voltar}>
        <ChevronLeft className="size-6 text-primaria" strokeWidth={2.4} />
      </BotaoIcone>
      <div className="min-w-0 flex-1 text-center lg:text-left">
        {titulo && <h1 className="truncate text-base font-bold lg:text-2xl">{titulo}</h1>}
        {subtitulo && <p className="truncate text-xs text-secundario lg:text-sm">{subtitulo}</p>}
      </div>
      <div className="flex min-w-10 justify-end gap-1">{acoes}</div>
    </div>
  );
}

export function CampusAtual() {
  const { data: u } = useSessao();
  return (
    <Link to="/perfil/editar" className="group inline-flex min-w-0 items-center gap-1.5 text-sm">
      <MapPin className="size-4 shrink-0 text-primaria" />
      <span className="truncate font-bold text-titulo">Unifesp · {u?.campus ?? "Campus"}</span>
      <ChevronLeft className="size-4 shrink-0 -rotate-90 text-primaria transition-transform group-hover:translate-y-0.5" strokeWidth={2.5} />
    </Link>
  );
}

/** Barra fixa no rodapé (CTA principal) — no desktop vira bloco normal. */
export function BarraAcao({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-flutuante lg:static lg:border-none lg:bg-transparent lg:p-0 lg:shadow-none",
        className,
      )}
    >
      <div className="mx-auto max-w-xl lg:max-w-none">{children}</div>
    </div>
  );
}
