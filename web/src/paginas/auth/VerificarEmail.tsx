import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Botao, BotaoIcone } from "../../componentes/ui/Botao";
import { mensagemDeErro } from "../../dominio/erros";
import { chaves } from "../../hooks/dados";
import { api } from "../../servicos";
import { avisar } from "../../utils/avisos";
import { cx } from "../../utils/formato";
import { LayoutAuth } from "./LayoutAuth";

const DIGITOS = 6;

export default function VerificarEmail() {
  const [params] = useSearchParams();
  const email = params.get("email") ?? "";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState<string[]>(Array(DIGITOS).fill(""));
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(30);
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!email) navigate("/cadastro", { replace: true });
    refs.current[0]?.focus();
  }, [email, navigate]);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const verificar = async (valor: string) => {
    setEnviando(true);
    setErro(undefined);
    try {
      const u = await api.auth.verificarEmail(email, valor);
      qc.setQueryData(chaves.sessao, u);
      avisar({ tipo: "sucesso", texto: `Bem-vindo(a) ao Unifood, ${u.nome.split(" ")[0]}!` });
      navigate("/", { replace: true });
    } catch (e) {
      setErro(mensagemDeErro(e));
      setCodigo(Array(DIGITOS).fill(""));
      refs.current[0]?.focus();
    } finally {
      setEnviando(false);
    }
  };

  const alterar = (i: number, v: string) => {
    const digitos = v.replace(/\D/g, "");
    if (!digitos) {
      setCodigo((c) => c.map((x, j) => (j === i ? "" : x)));
      return;
    }
    const novo = [...codigo];
    // suporta colar o código inteiro
    for (let k = 0; k < digitos.length && i + k < DIGITOS; k++) novo[i + k] = digitos[k]!;
    setCodigo(novo);
    const proximo = Math.min(i + digitos.length, DIGITOS - 1);
    refs.current[proximo]?.focus();
    if (novo.every(Boolean)) void verificar(novo.join(""));
  };

  return (
    <LayoutAuth
      topo={
        <div className="px-2 py-2 lg:px-8 lg:py-6">
          <BotaoIcone rotulo="Voltar" variante="transparente" onClick={() => navigate("/cadastro")}>
            <ChevronLeft className="size-6 text-primaria" strokeWidth={2.4} />
          </BotaoIcone>
        </div>
      }
    >
      <div className="flex size-16 items-center justify-center rounded-full bg-primaria-suave">
        <MailCheck className="size-8 text-primaria" />
      </div>
      <h1 className="mt-5 text-[28px] leading-tight font-extrabold tracking-tight">Confirme seu e-mail</h1>
      <p className="mt-1.5 text-secundario">
        Enviamos um código de 6 dígitos para <strong className="text-titulo">{email}</strong>. Ele vale por 15 minutos.
      </p>

      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (codigo.every(Boolean)) void verificar(codigo.join(""));
        }}
      >
        <fieldset className="flex justify-between gap-2" aria-label="Código de verificação">
          {codigo.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={d}
              onChange={(e) => alterar(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !codigo[i] && i > 0) refs.current[i - 1]?.focus();
              }}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              aria-label={`Dígito ${i + 1}`}
              maxLength={DIGITOS}
              className={cx(
                "aspect-[4/5] w-full max-w-14 rounded-card border-2 text-center text-2xl font-extrabold text-titulo transition-colors outline-none focus:border-titulo",
                erro ? "border-primaria" : d ? "border-titulo" : "border-borda-forte",
              )}
            />
          ))}
        </fieldset>
        {erro && (
          <p role="alert" className="mt-3 text-sm font-medium text-primaria-texto">
            {erro}
          </p>
        )}
        <Botao type="submit" tamanho="lg" bloco carregando={enviando} disabled={!codigo.every(Boolean)} className="mt-6">
          Confirmar
        </Botao>
      </form>

      <div className="mt-6 text-center text-[15px] text-secundario">
        Não recebeu?{" "}
        {espera > 0 ? (
          <span>Reenviar em 0:{String(espera).padStart(2, "0")}</span>
        ) : (
          <button
            type="button"
            className="font-bold text-primaria-texto hover:underline"
            onClick={async () => {
              await api.auth.reenviarCodigo(email);
              setEspera(30);
            }}
          >
            Reenviar código
          </button>
        )}
      </div>
    </LayoutAuth>
  );
}
