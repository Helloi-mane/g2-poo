import { BotaoLink } from "../componentes/ui/Botao";
import { EstadoVazio } from "../componentes/ui/Basicos";

export default function NaoEncontrado() {
  return (
    <EstadoVazio
      emoji="🧭"
      titulo="Página não encontrada"
      texto="O link pode estar quebrado ou o conteúdo foi removido."
      acao={<BotaoLink to="/">Voltar ao início</BotaoLink>}
    />
  );
}
