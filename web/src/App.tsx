import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AppShell, Logo } from "./componentes/layout/Shell";
import { Toaster } from "./componentes/ui/Toaster";
import { useSessao } from "./hooks/dados";
import { Inicio } from "./paginas/Inicio";

const Entrar = lazy(() => import("./paginas/auth/Entrar"));
const Cadastro = lazy(() => import("./paginas/auth/Cadastro"));
const VerificarEmail = lazy(() => import("./paginas/auth/VerificarEmail"));
// telas menos acessadas são carregadas sob demanda (bundle inicial menor no celular)
const Busca = lazy(() => import("./paginas/Busca"));
const ProdutoPagina = lazy(() => import("./paginas/Produto"));
const Loja = lazy(() => import("./paginas/Loja"));
const Reservas = lazy(() => import("./paginas/Reservas"));
const ReservaDetalhe = lazy(() => import("./paginas/ReservaDetalhe"));
const Conversas = lazy(() => import("./paginas/Conversas"));
const Chat = lazy(() => import("./paginas/Chat"));
const Perfil = lazy(() => import("./paginas/Perfil"));
const EditarPerfil = lazy(() => import("./paginas/EditarPerfil"));
const NaoEncontrado = lazy(() => import("./paginas/NaoEncontrado"));
const Painel = lazy(() => import("./paginas/vendedor/Painel"));
const MeusProdutos = lazy(() => import("./paginas/vendedor/MeusProdutos"));
const FormProduto = lazy(() => import("./paginas/vendedor/FormProduto"));
const Pontos = lazy(() => import("./paginas/vendedor/Pontos"));
const ReservasRecebidas = lazy(() => import("./paginas/vendedor/ReservasRecebidas"));
const Relatorio = lazy(() => import("./paginas/vendedor/Relatorio"));

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-primaria">
      <Logo claro className="animate-pulse text-5xl" />
    </div>
  );
}

function CarregandoPagina() {
  return (
    <div className="flex justify-center py-24" aria-label="Carregando">
      <span className="size-8 animate-spin rounded-full border-[3px] border-primaria-suave border-t-primaria" />
    </div>
  );
}

function Protegida({ children }: { children: ReactNode }) {
  const { data: usuario, isPending } = useSessao();
  const local = useLocation();
  if (isPending) return <Splash />;
  if (!usuario) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  return children;
}

function SoVendedor({ children }: { children: ReactNode }) {
  const { data: usuario } = useSessao();
  if (!usuario?.perfilVendedor) return <Navigate to="/perfil?ativar=1" replace />;
  return children;
}

function SoVisitante({ children }: { children: ReactNode }) {
  const { data: usuario, isPending } = useSessao();
  if (isPending) return <Splash />;
  if (usuario) return <Navigate to="/" replace />;
  return children;
}

function RolarParaTopo() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <RolarParaTopo />
      <Toaster />
      <Suspense fallback={<CarregandoPagina />}>
        <Routes>
          <Route path="/entrar" element={<SoVisitante><Entrar /></SoVisitante>} />
          <Route path="/cadastro" element={<SoVisitante><Cadastro /></SoVisitante>} />
          <Route path="/verificar-email" element={<SoVisitante><VerificarEmail /></SoVisitante>} />

          <Route element={<Protegida><AppShell /></Protegida>}>
            <Route index element={<Inicio />} />
            <Route path="busca" element={<Busca />} />
            <Route path="produto/:id" element={<ProdutoPagina />} />
            <Route path="loja/:id" element={<Loja />} />
            <Route path="reservas" element={<Reservas />} />
            <Route path="reservas/:id" element={<ReservaDetalhe visao="cliente" />} />
            <Route path="conversas" element={<Conversas />} />
            <Route path="conversas/:id" element={<Chat />} />
            <Route path="perfil" element={<Perfil />} />
            <Route path="perfil/editar" element={<EditarPerfil />} />

            <Route path="minha-loja" element={<SoVendedor><Painel /></SoVendedor>} />
            <Route path="minha-loja/produtos" element={<SoVendedor><MeusProdutos /></SoVendedor>} />
            <Route path="minha-loja/produtos/novo" element={<SoVendedor><FormProduto /></SoVendedor>} />
            <Route path="minha-loja/produtos/:id/editar" element={<SoVendedor><FormProduto /></SoVendedor>} />
            <Route path="minha-loja/relatorio" element={<SoVendedor><Relatorio /></SoVendedor>} />
            <Route path="minha-loja/pontos" element={<SoVendedor><Pontos /></SoVendedor>} />
            <Route path="minha-loja/reservas" element={<SoVendedor><ReservasRecebidas /></SoVendedor>} />
            <Route path="minha-loja/reservas/:id" element={<SoVendedor><ReservaDetalhe visao="vendedor" /></SoVendedor>} />
            <Route path="*" element={<NaoEncontrado />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
