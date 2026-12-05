import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, Mail, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { Logo } from "../../componentes/layout/Shell";
import { Botao } from "../../componentes/ui/Botao";
import { Campo } from "../../componentes/ui/Campos";
import { ErroDominio, mensagemDeErro } from "../../dominio/erros";
import { chaves } from "../../hooks/dados";
import { CONTAS_DEMO } from "../../mock/seed";
import { api, usandoMock } from "../../servicos";
import { LayoutAuth } from "./LayoutAuth";

const esquema = z.object({
  email: z.string().trim().min(1, "Informe seu e-mail"),
  senha: z.string().min(1, "Informe sua senha"),
});
type Dados = z.infer<typeof esquema>;

export default function Entrar() {
  const navigate = useNavigate();
  const local = useLocation();
  const qc = useQueryClient();
  const [erroGeral, setErroGeral] = useState<string>();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Dados>({ resolver: zodResolver(esquema) });

  const enviar = handleSubmit(async ({ email, senha }) => {
    setErroGeral(undefined);
    try {
      const u = await api.auth.entrar(email, senha);
      qc.setQueryData(chaves.sessao, u);
      navigate((local.state as { de?: string } | null)?.de ?? "/", { replace: true });
    } catch (e) {
      if (e instanceof ErroDominio && e.codigo === "EMAIL_NAO_VERIFICADO") {
        await api.auth.reenviarCodigo(email);
        navigate(`/verificar-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setErroGeral(mensagemDeErro(e));
    }
  });

  const preencher = (c: { email: string; senha: string }) => {
    setValue("email", c.email);
    setValue("senha", c.senha);
  };

  return (
    <LayoutAuth>
      <div className="pt-12 lg:pt-0">
        <Logo className="text-[40px] lg:hidden" />
        <h1 className="mt-6 text-[28px] leading-tight font-extrabold tracking-tight lg:mt-0">Que bom te ver por aqui!</h1>
        <p className="mt-1.5 text-secundario">Entre com seu e-mail institucional da Unifesp.</p>
      </div>

      <form onSubmit={enviar} noValidate className="mt-8 flex flex-col gap-4">
        <Campo rotulo="E-mail institucional" type="email" autoComplete="email" inputMode="email" placeholder="voce@unifesp.br" icone={<Mail className="size-5" />} erro={errors.email?.message} {...register("email")} />
        <Campo rotulo="Senha" type="password" autoComplete="current-password" placeholder="Sua senha" icone={<Lock className="size-5" />} erro={errors.senha?.message} {...register("senha")} />
        {erroGeral && (
          <p role="alert" className="rounded-campo bg-primaria-suave px-3.5 py-2.5 text-sm font-medium text-primaria-texto">
            {erroGeral}
          </p>
        )}
        <Botao type="submit" tamanho="lg" bloco carregando={isSubmitting} className="mt-2">
          Entrar
        </Botao>
      </form>

      <p className="mt-6 text-center text-[15px] text-secundario">
        Ainda não tem conta?{" "}
        <Link to="/cadastro" className="font-bold text-primaria-texto hover:underline">
          Cadastre-se
        </Link>
      </p>

      {usandoMock && (
      <div className="mt-10 rounded-card border border-dashed border-borda-forte p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-titulo">
          <Sparkles className="size-4 text-primaria" /> Contas de demonstração
        </p>
        <p className="mt-1 text-[13px] text-secundario">Dados fictícios guardados só neste navegador.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Botao variante="neutra" tamanho="sm" onClick={() => preencher(CONTAS_DEMO.cliente)}>
            Cliente
          </Botao>
          <Botao variante="neutra" tamanho="sm" onClick={() => preencher(CONTAS_DEMO.vendedor)}>
            Vendedora
          </Botao>
        </div>
      </div>
      )}
    </LayoutAuth>
  );
}
