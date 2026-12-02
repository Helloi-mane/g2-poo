import { zodResolver } from "@hookform/resolvers/zod";
import { Camera } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { z } from "zod";
import { BarraAcao, TopBar } from "../componentes/layout/Shell";
import { Avatar } from "../componentes/ui/Basicos";
import { Botao } from "../componentes/ui/Botao";
import { AreaTexto, Campo, Seletor } from "../componentes/ui/Campos";
import { CAMPI, CURSOS } from "../dominio/constantes";
import { useEditarLoja, useEditarPerfil, useSessao } from "../hooks/dados";
import { lerFoto } from "../utils/foto";

const esquema = z.object({
  nome: z.string().trim().min(3, "Informe seu nome"),
  curso: z.string().min(1),
  campus: z.string().min(1),
  telefone: z.string().optional(),
  nomeLoja: z.string().optional(),
  bio: z.string().max(160).optional(),
});
type Dados = z.infer<typeof esquema>;

export default function EditarPerfil() {
  const { data: u } = useSessao();
  const navigate = useNavigate();
  const editar = useEditarPerfil();
  const editarLoja = useEditarLoja();
  const [foto, setFoto] = useState(u?.fotoUrl);
  const [erroFoto, setErroFoto] = useState<string>();
  const { register, handleSubmit, formState } = useForm<Dados>({
    resolver: zodResolver(esquema),
    defaultValues: { nome: u?.nome, curso: u?.curso, campus: u?.campus, telefone: u?.telefone, nomeLoja: u?.perfilVendedor?.nomeLoja, bio: u?.perfilVendedor?.bio },
  });
  if (!u) return null;

  const salvar = handleSubmit(async (d) => {
    await editar.mutateAsync({ nome: d.nome, curso: d.curso, campus: d.campus, telefone: d.telefone, fotoUrl: foto });
    if (u.perfilVendedor && d.nomeLoja) await editarLoja.mutateAsync({ nomeLoja: d.nomeLoja, bio: d.bio });
    navigate("/perfil");
  });

  return (
    <form onSubmit={salvar} className="lg:mx-auto lg:max-w-2xl">
      <TopBar titulo="Editar perfil" voltarPara="/perfil" />
      <div className="flex flex-col gap-5 px-4 pt-6 pb-32 lg:px-0 lg:pb-0">
        <div className="flex items-center gap-4">
          <label className="group relative cursor-pointer">
            <Avatar nome={u.nome} url={foto} tamanho={80} />
            <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border-2 border-white bg-primaria text-white">
              <Camera className="size-4" />
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = await lerFoto(f, 320);
                if ("erro" in r) setErroFoto(r.erro);
                else {
                  setErroFoto(undefined);
                  setFoto(r.url);
                }
              }}
            />
            <span className="sr-only">Trocar foto</span>
          </label>
          <div>
            <p className="font-semibold text-titulo">Foto de perfil</p>
            <p className="text-[13px] text-secundario">{erroFoto ?? "JPG, PNG ou WEBP até 5 MB"}</p>
          </div>
        </div>
        <Campo rotulo="Nome" erro={formState.errors.nome?.message} {...register("nome")} />
        <Campo rotulo="E-mail institucional" value={u.email} disabled ajuda="Não pode ser alterado e não aparece para outros usuários." readOnly />
        <div className="grid gap-5 sm:grid-cols-2">
          <Seletor rotulo="Curso" {...register("curso")}>
            {CURSOS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Seletor>
          <Seletor rotulo="Campus" {...register("campus")}>
            {CAMPI.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Seletor>
        </div>
        <Campo rotulo="Telefone (opcional)" type="tel" inputMode="tel" autoComplete="tel" placeholder="(12) 90000-0000" ajuda="Usado só para avisos. Não é exibido." {...register("telefone")} />
        {u.perfilVendedor && (
          <>
            <h2 className="mt-3 text-lg font-bold">Loja</h2>
            <Campo rotulo="Nome da loja" maxLength={40} {...register("nomeLoja")} />
            <AreaTexto rotulo="Descrição da loja" maxLength={160} {...register("bio")} />
          </>
        )}
      </div>
      <BarraAcao className="lg:mt-8">
        <Botao type="submit" bloco tamanho="lg" carregando={formState.isSubmitting}>
          Salvar alterações
        </Botao>
      </BarraAcao>
    </form>
  );
}
