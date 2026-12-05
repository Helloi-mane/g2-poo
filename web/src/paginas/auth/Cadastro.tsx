import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronLeft, GraduationCap, Lock, Mail, MapPin, UserRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { z } from "zod";
import { Botao, BotaoIcone } from "../../componentes/ui/Botao";
import { Campo, Seletor } from "../../componentes/ui/Campos";
import { CAMPI, CURSOS } from "../../dominio/constantes";
import { mensagemDeErro } from "../../dominio/erros";
import { chaves } from "../../hooks/dados";
import { emailValido } from "../../dominio/regras";
import { api } from "../../servicos";
import { cx } from "../../utils/formato";
import { LayoutAuth } from "./LayoutAuth";

const esquema = z
  .object({
    nome: z.string().trim().min(3, "Informe seu nome completo"),
    email: z.string().trim().toLowerCase().refine(emailValido, "Use seu e-mail @unifesp.br"),
    curso: z.string().min(1, "Escolha seu curso"),
    campus: z.string().min(1, "Escolha seu campus"),
    senha: z.string().min(8, "Mínimo de 8 caracteres"),
    confirmar: z.string(),
    aceite: z.literal(true, { error: "Você precisa aceitar para continuar" }),
  })
  .refine((d) => d.senha === d.confirmar, { path: ["confirmar"], message: "As senhas não coincidem" });
type Dados = z.input<typeof esquema>;

function forcaSenha(s: string) {
  let f = 0;
  if (s.length >= 8) f++;
  if (s.length >= 12) f++;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) f++;
  if (/\d/.test(s) && /[^A-Za-z0-9]/.test(s)) f++;
  return f;
}

export default function Cadastro() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [erroGeral, setErroGeral] = useState<string>();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Dados>({ resolver: zodResolver(esquema), defaultValues: { campus: "São José dos Campos", curso: "" } });
  const forca = forcaSenha(watch("senha") ?? "");

  const enviar = handleSubmit(async (d) => {
    setErroGeral(undefined);
    try {
      const { email } = await api.auth.cadastrar({ nome: d.nome, email: d.email, senha: d.senha, curso: d.curso, campus: d.campus });
      // A API real já entra direto (ainda não tem verificação por e-mail); o mock pede o código.
      const jaEntrou = await api.auth.usuarioAtual();
      if (jaEntrou) {
        qc.setQueryData(chaves.sessao, jaEntrou);
        navigate("/", { replace: true });
        return;
      }
      navigate(`/verificar-email?email=${encodeURIComponent(email)}`);
    } catch (e) {
      setErroGeral(mensagemDeErro(e));
    }
  });

  return (
    <LayoutAuth
      topo={
        <div className="px-2 py-2 lg:px-8 lg:py-6">
          <BotaoIcone rotulo="Voltar" variante="transparente" onClick={() => navigate("/entrar")}>
            <ChevronLeft className="size-6 text-primaria" strokeWidth={2.4} />
          </BotaoIcone>
        </div>
      }
    >
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">Crie sua conta</h1>
      <p className="mt-1.5 text-secundario">Só entra quem é da Unifesp — assim a comunidade fica segura.</p>

      <form onSubmit={enviar} noValidate className="mt-7 flex flex-col gap-4">
        <Campo rotulo="Nome completo" autoComplete="name" placeholder="Como aparece para os outros" icone={<UserRound className="size-5" />} erro={errors.nome?.message} {...register("nome")} />
        <Campo
          rotulo="E-mail institucional"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="voce@unifesp.br"
          icone={<Mail className="size-5" />}
          erro={errors.email?.message}
          ajuda="Seu e-mail nunca aparece para outros usuários."
          {...register("email")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Seletor rotulo="Curso" erro={errors.curso?.message} {...register("curso")}>
            <option value="" disabled>
              Selecione
            </option>
            {CURSOS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Seletor>
          <Seletor rotulo="Campus" erro={errors.campus?.message} {...register("campus")}>
            {CAMPI.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Seletor>
        </div>
        <div>
          <Campo rotulo="Senha" type="password" autoComplete="new-password" placeholder="Mínimo de 8 caracteres" icone={<Lock className="size-5" />} erro={errors.senha?.message} {...register("senha")} />
          <div className="mt-2 flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={cx(
                  "h-1 flex-1 rounded-full transition-colors",
                  i < forca ? (forca <= 1 ? "bg-primaria" : forca === 2 ? "bg-estrela" : "bg-sucesso") : "bg-borda",
                )}
              />
            ))}
          </div>
        </div>
        <Campo rotulo="Confirme a senha" type="password" autoComplete="new-password" icone={<Lock className="size-5" />} erro={errors.confirmar?.message} {...register("confirmar")} />

        <label className="flex items-start gap-3 text-sm text-texto">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primaria" {...register("aceite")} />
          <span>
            Li e concordo com as regras da comunidade: pagamento e entrega são combinados presencialmente no campus.
            {errors.aceite && <span className="mt-1 block font-medium text-primaria-texto">{errors.aceite.message}</span>}
          </span>
        </label>

        {erroGeral && (
          <p role="alert" className="rounded-campo bg-primaria-suave px-3.5 py-2.5 text-sm font-medium text-primaria-texto">
            {erroGeral}
          </p>
        )}
        <Botao type="submit" tamanho="lg" bloco carregando={isSubmitting} className="mt-1">
          Criar conta
        </Botao>
      </form>
      <p className="mt-6 text-center text-[15px] text-secundario">
        Já tem conta?{" "}
        <Link to="/entrar" className="font-bold text-primaria-texto hover:underline">
          Entrar
        </Link>
      </p>
      <p className="mt-6 flex items-center justify-center gap-4 text-xs text-secundario">
        <span className="inline-flex items-center gap-1"><GraduationCap className="size-3.5" /> só @unifesp.br</span>
        <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> retirada no campus</span>
      </p>
    </LayoutAuth>
  );
}
