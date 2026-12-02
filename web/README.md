# Unifood — Frontend

Interface web **mobile-first** do marketplace universitário (ver `../README.md` e a nota *Unifood* do planejamento).
Funciona no navegador do celular, pode ser instalada na tela inicial (PWA) e se adapta ao desktop.

## Como rodar

```bash
cd projeto/web
npm install
npm run dev          # http://localhost:5173
npm run build        # typecheck (tsc) + build de produção em dist/
```

- **Pré-visualização de celular:** com o `npm run dev` rodando, abra `http://localhost:5173/celular.html` (moldura 390×844). Use `?rota=/minha-loja` para abrir direto numa tela.
- **Contas de demonstração** (botões na tela de login), senha `unifesp123`:
  - `demo@unifesp.br` — cliente
  - `vendedor@unifesp.br` — vendedora ("Doces da Ju")
- Os dados são fictícios e ficam no `localStorage` do navegador. Perfil → *Restaurar dados de demonstração* volta ao estado inicial.
- No cadastro, o "e-mail" com o código de verificação aparece como aviso na tela (e no console).

## Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · React Router · TanStack Query · React Hook Form + Zod · Motion · Lucide · PWA (`vite-plugin-pwa`).

## Design

Inspirado no iFood: vermelho `#EA1D2C` como cor principal, fundo branco, cards com foto grande, categorias em círculos, barra fixa vermelha de ação no rodapé, bottom sheets e tab bar inferior no celular; header com busca e grades de 4–5 colunas no desktop (≥ 1024 px). Os tokens ficam em `src/estilos/globais.css`.

## Arquitetura

```
src/
├─ dominio/      tipos, enums, erros e regras puras (espelham a seção 5 do planejamento)
├─ servicos/     contratos (interfaces) + escolha da implementação (mock ou HTTP)
├─ mock/         seed + implementação em memória com as regras de negócio da seção 4
├─ hooks/        hooks de dados (React Query) — a única coisa que as telas usam
├─ componentes/  ui/ (botões, campos, sheet...), layout/ (shell, tab bar), dominio/ (cards)
├─ paginas/      telas (auth/, vendedor/ e as do cliente)
└─ utils/        formatação, avisos (toasts), leitura/compressão de foto
```

As telas **nunca** importam o mock: falam com `hooks/dados.ts` → `servicos/index.ts` → `Servicos` (interface).

### Ligando no back-end

Quando o `main.ts` expuser a API HTTP:

1. Implemente `src/servicos/http/servicosHttp.ts` (o contrato de rotas esperado está documentado no topo do arquivo).
2. Rode com `VITE_USAR_MOCK=false` (e `VITE_API_URL` se a API não estiver em `/api`).

Nenhuma tela precisa mudar.
