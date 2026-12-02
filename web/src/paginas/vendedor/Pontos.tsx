import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { InfoPonto, useAgora } from "../../componentes/dominio/Cards";
import { TopBar } from "../../componentes/layout/Shell";
import { Badge, Chip, EstadoVazio, Skeleton } from "../../componentes/ui/Basicos";
import { Botao, BotaoIcone } from "../../componentes/ui/Botao";
import { Campo } from "../../componentes/ui/Campos";
import { Sheet } from "../../componentes/ui/Sheet";
import { DIAS_ORDENADOS, ROTULO_DIA_CURTO, type DiaDaSemana } from "../../dominio/enums";
import { mensagemDeErro } from "../../dominio/erros";
import { pontoAtivoEm } from "../../dominio/regras";
import type { PontoDeVenda } from "../../dominio/tipos";
import { usePontos, useRemoverPonto, useSalvarPonto } from "../../hooks/dados";

const SUGESTOES_LOCAL = ["Bloco A — hall", "Bloco B — 2º andar", "Biblioteca", "Cantina", "Restaurante Universitário", "Moradia estudantil"];

type Rascunho = Omit<PontoDeVenda, "id"> & { id?: string };
const NOVO: Rascunho = { local: "", dias: [1, 3, 5], horaInicio: "12:00", horaFim: "14:00" };

export default function Pontos() {
  const [params, setParams] = useSearchParams();
  const primeiro = params.get("primeiro") === "1";
  const { data, isPending } = usePontos();
  const remover = useRemoverPonto();
  const agora = useAgora();
  const [rascunho, setRascunho] = useState<Rascunho | undefined>(primeiro ? NOVO : undefined);

  return (
    <div className="lg:mx-auto lg:max-w-3xl lg:pt-2">
      <TopBar
        titulo="Pontos de venda"
        voltarPara="/minha-loja"
        acoes={
          <BotaoIcone rotulo="Novo ponto" variante="transparente" onClick={() => setRascunho(NOVO)}>
            <Plus className="size-6 text-primaria" />
          </BotaoIcone>
        }
      />
      <div className="px-4 pt-4 pb-10 lg:px-0">
        {primeiro && (
          <div className="mb-5 rounded-card bg-sucesso-suave p-4 text-sm text-[#1d6b3d]">
            <strong className="block text-base">Seu perfil de vendedor está ativo! 🎉</strong>
            Agora diga onde e quando você vende no campus. Pode cadastrar quantos quiser.
          </div>
        )}
        <p className="mb-4 text-sm text-secundario">
          Os clientes escolhem um destes pontos ao reservar. Pontos no mesmo dia não podem ter horários sobrepostos.
        </p>
        {isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : !data?.length ? (
          <EstadoVazio emoji="📍" titulo="Nenhum ponto de venda" texto="Cadastre o primeiro para começar a receber reservas." acao={<Botao onClick={() => setRascunho(NOVO)}>Cadastrar ponto</Botao>} />
        ) : (
          <ul className="flex flex-col gap-3">
            {data.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-card border border-borda p-4">
                <div className="min-w-0 flex-1">
                  <InfoPonto ponto={p} destaque={pontoAtivoEm(p, agora)} />
                  {pontoAtivoEm(p, agora) && (
                    <Badge tom="verde" className="mt-2 ml-12">
                      Ativo agora
                    </Badge>
                  )}
                </div>
                <BotaoIcone rotulo="Editar" variante="transparente" onClick={() => setRascunho(p)}>
                  <Pencil className="size-5" />
                </BotaoIcone>
                <BotaoIcone rotulo="Remover" variante="transparente" onClick={() => remover.mutate(p.id)}>
                  <Trash2 className="size-5 text-primaria" />
                </BotaoIcone>
              </li>
            ))}
          </ul>
        )}
        {!!data?.length && (
          <Botao variante="secundaria" bloco className="mt-4" icone={<Plus className="size-5" />} onClick={() => setRascunho(NOVO)}>
            Adicionar ponto de venda
          </Botao>
        )}
      </div>

      {rascunho && (
        <FormPonto
          inicial={rascunho}
          aoFechar={() => {
            setRascunho(undefined);
            if (primeiro) setParams({}, { replace: true });
          }}
        />
      )}
    </div>
  );
}

function FormPonto({ inicial, aoFechar }: { inicial: Rascunho; aoFechar: () => void }) {
  const [p, setP] = useState<Rascunho>(inicial);
  const [erro, setErro] = useState<string>();
  const salvar = useSalvarPonto();
  const alternarDia = (d: DiaDaSemana) => setP((x) => ({ ...x, dias: x.dias.includes(d) ? x.dias.filter((y) => y !== d) : [...x.dias, d] }));

  return (
    <Sheet
      aberto
      aoFechar={aoFechar}
      titulo={inicial.id ? "Editar ponto de venda" : "Novo ponto de venda"}
      rodape={
        <Botao
          bloco
          tamanho="lg"
          carregando={salvar.isPending}
          onClick={async () => {
            setErro(undefined);
            try {
              await salvar.mutateAsync(p);
              aoFechar();
            } catch (e) {
              setErro(mensagemDeErro(e));
            }
          }}
        >
          Salvar ponto
        </Botao>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <Campo rotulo="Local no campus" placeholder="Ex.: Bloco A — hall de entrada" icone={<MapPin className="size-5" />} value={p.local} onChange={(e) => setP({ ...p, local: e.target.value })} maxLength={60} />
          <div className="sem-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
            {SUGESTOES_LOCAL.map((s) => (
              <Chip key={s} onClick={() => setP({ ...p, local: s })} ativo={p.local === s}>
                {s}
              </Chip>
            ))}
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-titulo">Dias da semana</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_ORDENADOS.map((d) => {
              const ativo = p.dias.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarDia(d)}
                  className={`pressionavel h-11 rounded-campo border text-sm font-bold ${ativo ? "border-primaria bg-primaria text-white" : "border-borda-forte text-titulo"}`}
                >
                  {ROTULO_DIA_CURTO[d]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Começa às" type="time" step={900} value={p.horaInicio} onChange={(e) => setP({ ...p, horaInicio: e.target.value })} />
          <Campo rotulo="Termina às" type="time" step={900} value={p.horaFim} onChange={(e) => setP({ ...p, horaFim: e.target.value })} />
        </div>
        {erro && (
          <p role="alert" className="rounded-campo bg-primaria-suave px-3.5 py-2.5 text-sm font-medium text-primaria-texto">
            {erro}
          </p>
        )}
      </div>
    </Sheet>
  );
}
