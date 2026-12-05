import { criarServicosMock } from "../mock/servicosMock";
import type { Servicos } from "./contratos";
import { criarServicosHttp } from "./http/servicosHttp";

const usarMock = import.meta.env.VITE_USAR_MOCK !== "false";

/** true quando o app roda com os dados de exemplo (sem a API). Telas usam para esconder coisas só do mock. */
export const usandoMock = usarMock;

/** Ponto único de troca: mock hoje, API amanhã. As telas nunca importam o mock diretamente. */
export const api: Servicos = usarMock
  ? criarServicosMock()
  : criarServicosHttp(import.meta.env.VITE_API_URL ?? "/api");
