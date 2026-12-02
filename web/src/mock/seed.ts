/**
 * Dados fictícios para desenvolver o front sem back-end.
 * Datas são relativas ao momento em que o seed é gerado (primeiro acesso).
 */
import { StatusProduto, StatusReserva, TipoProduto } from "../dominio/enums";
import type { Conversa, Produto, Reserva, Usuario } from "../dominio/tipos";

export interface UsuarioMock extends Usuario {
  senhaHash: string;
  salt: string;
  codigoVerificacao?: { codigo: string; expiraEm: number };
}

export interface BancoMock {
  versao: number;
  usuarios: UsuarioMock[];
  produtos: Produto[];
  reservas: Reserva[];
  conversas: Conversa[];
}

export const VERSAO_BANCO = 1;

export const foto = (id: string, w = 640) =>
  `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

export const CONTAS_DEMO = {
  cliente: { email: "demo@unifesp.br", senha: "unifesp123" },
  vendedor: { email: "vendedor@unifesp.br", senha: "unifesp123" },
};

const CAMPUS = "São José dos Campos";

/** Hash com salt (SHA-256) — o back-end real usa scrypt (classes.ts). */
export async function hashSenha(senha: string, salt: string): Promise<string> {
  const dados = new TextEncoder().encode(`${salt}:${senha}`);
  const buf = await crypto.subtle.digest("SHA-256", dados);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function gerarSeed(): Promise<BancoMock> {
  const agora = Date.now();
  const min = 60_000;
  const h = 60 * min;
  const iso = (ms: number) => new Date(ms).toISOString();
  const salt = "seed-salt";
  const senhaHash = await hashSenha("unifesp123", salt);

  const base = (u: Omit<UsuarioMock, "senhaHash" | "salt" | "emailVerificado" | "campus">): UsuarioMock => ({
    ...u,
    campus: CAMPUS,
    emailVerificado: true,
    senhaHash,
    salt,
  });

  const usuarios: UsuarioMock[] = [
    base({
      id: "u-lucas",
      nome: "Lucas Martins",
      email: "demo@unifesp.br",
      curso: "Ciência da Computação",
      numeroDeCompras: 7,
      numeroDeVendas: 0,
    }),
    base({
      id: "u-ju",
      nome: "Juliana Ramos",
      email: "vendedor@unifesp.br",
      curso: "Engenharia de Materiais",
      numeroDeCompras: 3,
      numeroDeVendas: 142,
      perfilVendedor: {
        nomeLoja: "Doces da Ju",
        bio: "Brownies, cookies e potes da felicidade feitos toda manhã. Encomendas pelo chat!",
        capaUrl: foto("1578985545062-69928b1d9587", 1200),
        avaliacao: 4.9,
        ativadoEm: iso(agora - 200 * 24 * h),
        pontosDeVenda: [
          { id: "p-ju-1", local: "Bloco A — hall de entrada", dias: [1, 3, 5], horaInicio: "09:30", horaFim: "12:00" },
          { id: "p-ju-2", local: "Biblioteca — área externa", dias: [2, 4], horaInicio: "14:00", horaFim: "17:30" },
          { id: "p-ju-3", local: "Moradia estudantil — portaria", dias: [0, 6], horaInicio: "15:00", horaFim: "20:00" },
        ],
      },
    }),
    base({
      id: "u-pedro",
      nome: "Pedro Henrique",
      email: "pedro.henrique@unifesp.br",
      curso: "Ciência da Computação",
      numeroDeCompras: 12,
      numeroDeVendas: 318,
      perfilVendedor: {
        nomeLoja: "Marmitas do Pedro",
        bio: "Marmitas caseiras de 500 g. Cardápio muda todo dia — reserve até 10h.",
        capaUrl: foto("1621996346565-e3dbc646d9a9", 1200),
        avaliacao: 4.8,
        ativadoEm: iso(agora - 320 * 24 * h),
        pontosDeVenda: [
          { id: "p-pe-1", local: "Restaurante Universitário — entrada", dias: [1, 2, 3, 4, 5], horaInicio: "11:30", horaFim: "13:30" },
        ],
      },
    }),
    base({
      id: "u-carol",
      nome: "Carolina Mendes",
      email: "carolina.mendes@unifesp.br",
      curso: "Biotecnologia",
      numeroDeCompras: 21,
      numeroDeVendas: 87,
      perfilVendedor: {
        nomeLoja: "Fit da Carol",
        bio: "Bowls, saladas e sucos naturais. Opções veganas sinalizadas.",
        capaUrl: foto("1512621776951-a57141f2eefd", 1200),
        avaliacao: 4.7,
        ativadoEm: iso(agora - 90 * 24 * h),
        pontosDeVenda: [
          { id: "p-ca-1", local: "Bloco B — 2º andar", dias: [2, 4], horaInicio: "11:30", horaFim: "14:00" },
          { id: "p-ca-2", local: "Bloco B — 2º andar", dias: [1, 3], horaInicio: "18:00", horaFim: "19:30" },
        ],
      },
    }),
    base({
      id: "u-rafa",
      nome: "Rafael Souza",
      email: "rafael.souza@unifesp.br",
      curso: "Engenharia de Computação",
      numeroDeCompras: 4,
      numeroDeVendas: 205,
      perfilVendedor: {
        nomeLoja: "Lanches do Rafa",
        bio: "Hambúrguer artesanal, misto quente e salgados assados. Salva a fome do noturno!",
        capaUrl: foto("1550547660-d9450f859349", 1200),
        avaliacao: 4.6,
        ativadoEm: iso(agora - 150 * 24 * h),
        pontosDeVenda: [
          { id: "p-ra-1", local: "Cantina — mesas externas", dias: [1, 2, 3, 4, 5], horaInicio: "08:00", horaFim: "22:30" },
          { id: "p-ra-2", local: "Moradia estudantil — salão", dias: [0, 6], horaInicio: "10:00", horaFim: "22:00" },
        ],
      },
    }),
    base({
      id: "u-bia",
      nome: "Beatriz Lima",
      email: "beatriz.lima@unifesp.br",
      curso: "Matemática Computacional",
      numeroDeCompras: 9,
      numeroDeVendas: 64,
      perfilVendedor: {
        nomeLoja: "Café da Bia",
        bio: "Café coado, latte e fornadas de pão caseiro para a primeira aula.",
        capaUrl: foto("1541167760496-1628856ab772", 1200),
        avaliacao: 4.9,
        ativadoEm: iso(agora - 60 * 24 * h),
        pontosDeVenda: [
          { id: "p-bi-1", local: "Prédio da Pós — térreo", dias: [1, 2, 3, 4, 5], horaInicio: "07:30", horaFim: "10:00" },
        ],
      },
    }),
    base({
      id: "u-gabriel",
      nome: "Gabriel Costa",
      email: "gabriel.costa@unifesp.br",
      curso: "Engenharia Biomédica",
      numeroDeCompras: 15,
      numeroDeVendas: 11,
      perfilVendedor: {
        nomeLoja: "Desapegos do Gabriel",
        bio: "Formando! Vendendo livros, periféricos e coisas do apê.",
        capaUrl: foto("1512820790803-83ca734da794", 1200),
        avaliacao: 5,
        ativadoEm: iso(agora - 30 * 24 * h),
        pontosDeVenda: [
          { id: "p-ga-1", local: "Biblioteca — recepção", dias: [1, 2, 3, 4, 5], horaInicio: "13:00", horaFim: "18:00" },
        ],
      },
    }),
    base({
      id: "u-lari",
      nome: "Larissa Alves",
      email: "larissa.alves@unifesp.br",
      curso: "Ciência e Tecnologia",
      numeroDeCompras: 6,
      numeroDeVendas: 23,
      perfilVendedor: {
        nomeLoja: "Brechó da Lari",
        bio: "Eletrônicos e roupas em ótimo estado. Aceito propostas pelo chat.",
        capaUrl: foto("1542291026-7eec264c27ff", 1200),
        avaliacao: 4.8,
        ativadoEm: iso(agora - 45 * 24 * h),
        pontosDeVenda: [
          { id: "p-la-1", local: "Bloco A — sala de estudos", dias: [1, 2, 3, 4, 5, 6], horaInicio: "10:00", horaFim: "21:00" },
        ],
      },
    }),
  ];

  let n = 0;
  const criado = () => iso(agora - (n++ + 1) * 37 * min);

  const alimento = (
    id: string,
    vendedorId: string,
    titulo: string,
    descricao: string,
    fotoId: string,
    preco: number,
    estoque: number,
    categoria: Extract<Produto, { tipo: "ALIMENTO" }>["categoria"],
    extra: { alergenicos?: string[]; feitoNoDia?: boolean } = {},
  ): Produto => ({
    id,
    tipo: TipoProduto.ALIMENTO,
    vendedorId,
    titulo,
    descricao,
    fotoUrl: foto(fotoId),
    preco,
    estoque,
    status: estoque > 0 ? StatusProduto.ATIVO : StatusProduto.ESGOTADO,
    categoria,
    alergenicos: extra.alergenicos,
    feitoNoDia: extra.feitoNoDia ?? true,
    criadoEm: criado(),
  });

  const item = (
    id: string,
    vendedorId: string,
    titulo: string,
    descricao: string,
    fotoId: string,
    preco: number,
    categoria: Extract<Produto, { tipo: "ITEM" }>["categoria"],
    condicao: "NOVO" | "USADO",
    estoque = 1,
  ): Produto => ({
    id,
    tipo: TipoProduto.ITEM,
    vendedorId,
    titulo,
    descricao,
    fotoUrl: foto(fotoId),
    preco,
    estoque,
    status: StatusProduto.ATIVO,
    categoria,
    condicao,
    criadoEm: criado(),
  });

  const produtos: Produto[] = [
    // Doces da Ju
    alimento("pr-brownie", "u-ju", "Brownie de chocolate meio amargo", "Casquinha crocante e miolo molhadinho. Pedaço generoso de ~120 g.", "1606313564200-e75d5e30476c", 7, 18, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    alimento("pr-cookie", "u-ju", "Cookie com gotas de chocolate", "Cookie estilo americano, assado na hora. Unidade de 90 g.", "1499636136210-6f4ee915583e", 6, 24, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    alimento("pr-pote", "u-ju", "Pote da felicidade de Oreo", "Camadas de brigadeiro, creme de baunilha e Oreo triturado. 250 ml.", "1563805042-7684c019e1cb", 14, 8, "DOCE", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-bolo", "u-ju", "Fatia de bolo de chocolate", "Bolo trufado com cobertura de ganache. Fatia grande.", "1578985545062-69928b1d9587", 9, 10, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    alimento("pr-mousse", "u-ju", "Mousse de morango", "Mousse leve com calda de morango natural. Copinho de 150 ml.", "1488477181946-6428a0291777", 8, 0, "DOCE", { alergenicos: ["leite"] }),
    alimento("pr-cookie-cesta", "u-ju", "Kit 5 mini cookies", "Cinco mini cookies sortidos (chocolate, baunilha e red velvet).", "1558961363-fa8fdf82db35", 12, 6, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    // Marmitas do Pedro
    alimento("pr-penne", "u-pedro", "Marmita: penne ao molho de tomate", "Penne com molho de tomate caseiro, carne moída e parmesão. 500 g.", "1621996346565-e3dbc646d9a9", 18, 12, "REFEICAO", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-camarao", "u-pedro", "Marmita: espaguete com camarão", "Espaguete ao alho e óleo com camarão e tomate-cereja. 450 g.", "1563379926898-05f4575a45d8", 26, 5, "REFEICAO", { alergenicos: ["glúten", "crustáceos"] }),
    alimento("pr-executivo", "u-pedro", "Marmita: prato executivo", "Arroz, feijão, frango grelhado, salada e farofa. 500 g.", "1504674900247-0877df9cc836", 20, 15, "REFEICAO"),
    // Fit da Carol
    alimento("pr-bowl", "u-carol", "Buddha bowl vegano", "Grão-de-bico, abacate, quinoa, legumes assados e molho tahine.", "1512621776951-a57141f2eefd", 22, 7, "SAUDAVEL", { alergenicos: ["gergelim"] }),
    alimento("pr-salada", "u-carol", "Salada de frango com quinoa", "Mix de folhas, frango desfiado, quinoa e tomate. Molho à parte.", "1546069901-ba9599a7e63c", 19, 9, "SAUDAVEL"),
    alimento("pr-suco", "u-carol", "Suco de laranja natural 500 ml", "Espremido na hora, sem açúcar.", "1600271886742-f049cd451bba", 8, 20, "BEBIDA"),
    alimento("pr-smoothie", "u-carol", "Smoothie verde detox", "Couve, maçã, gengibre e limão. 400 ml.", "1622597467836-f3285f2131b8", 11, 10, "BEBIDA"),
    alimento("pr-salada2", "u-carol", "Salada caesar", "Alface romana, croutons, parmesão e molho caesar da casa.", "1540189549336-e6e99c3679fe", 17, 4, "SAUDAVEL", { alergenicos: ["glúten", "leite", "ovo"] }),
    // Lanches do Rafa
    alimento("pr-burger", "u-rafa", "Hambúrguer artesanal clássico", "Blend de 150 g, queijo prato, alface, tomate e molho da casa no pão brioche.", "1568901346375-23c9450c58cd", 22, 14, "LANCHE", { alergenicos: ["glúten", "leite", "ovo"] }),
    alimento("pr-burger2", "u-rafa", "Smash burger duplo", "Dois smash de 90 g, cheddar e cebola caramelizada.", "1586190848861-99aa4a171e90", 25, 9, "LANCHE", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-misto", "u-rafa", "Misto quente na chapa", "Pão de forma, presunto e muçarela. Sai quentinho.", "1528735602780-2552fd46c7af", 8, 30, "LANCHE", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-natural", "u-rafa", "Sanduíche natural de frango", "Pão integral, frango com cenoura, alface e tomate.", "1553909489-cd47e0907980", 10, 12, "LANCHE", { alergenicos: ["glúten"] }),
    alimento("pr-pastel", "u-rafa", "Pastel assado de carne", "Massa leve assada, recheio de carne temperada. Unidade.", "1601050690597-df0568f70950", 6, 25, "SALGADO", { alergenicos: ["glúten"] }),
    alimento("pr-pizza", "u-rafa", "Fatia de pizza de calabresa", "Fatia grande, massa de fermentação natural.", "1565299624946-b28f40a0ae38", 9, 16, "SALGADO", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-pizza2", "u-rafa", "Fatia de pizza margherita", "Molho de tomate, muçarela de búfala e manjericão.", "1574071318508-1cdbab80d002", 10, 10, "SALGADO", { alergenicos: ["glúten", "leite"] }),
    // Café da Bia
    alimento("pr-latte", "u-bia", "Café latte 300 ml", "Espresso duplo com leite vaporizado. Opção de leite vegetal pelo chat.", "1541167760496-1628856ab772", 9, 25, "BEBIDA", { alergenicos: ["leite"] }),
    alimento("pr-cappuccino", "u-bia", "Cappuccino cremoso", "Espresso, leite e espuma com canela.", "1509042239860-f550ce710b93", 10, 20, "BEBIDA", { alergenicos: ["leite"] }),
    alimento("pr-croissant", "u-bia", "Croissant de manteiga", "Folhado, amanteigado e crocante. Fornada às 7h.", "1555507036-ab1f4038808a", 8, 12, "SALGADO", { alergenicos: ["glúten", "leite"] }),
    alimento("pr-pao", "u-bia", "Pão de fermentação natural", "Pão rústico de 600 g, casca crocante.", "1509440159596-0249088772ff", 18, 4, "SALGADO", { alergenicos: ["glúten"] }),
    alimento("pr-rabanada", "u-bia", "Rabanada com frutas", "Brioche empanado com banana, mirtilo e mel.", "1484723091739-30a097e8f929", 13, 6, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    alimento("pr-donut", "u-bia", "Donut com granulado", "Donut fofinho com cobertura de chocolate e granulado colorido.", "1551024601-bec78aea704b", 7, 10, "DOCE", { alergenicos: ["glúten", "ovo", "leite"] }),
    // Desapegos do Gabriel
    item("it-livros", "u-gabriel", "Kit 6 livros de empreendedorismo", "Lean Startup, Zero to One e outros. Bom estado, sem rabiscos.", "1512820790803-83ca734da794", 90, "LIVROS", "USADO"),
    item("it-livro", "u-gabriel", "Livro Milk and Honey (inglês)", "Edição em capa dura, praticamente novo.", "1544947950-fa07a98d237f", 35, "LIVROS", "USADO"),
    item("it-fone", "u-gabriel", "Fone de ouvido over-ear", "Bluetooth, bateria de ~20h. Acompanha cabo e case.", "1505740420928-5e560c06d30e", 120, "ELETRONICOS", "USADO"),
    item("it-teclado", "u-gabriel", "Teclado sem fio slim", "Layout ABNT2, pilhas inclusas.", "1587829741301-dc798b83add3", 70, "ELETRONICOS", "USADO"),
    item("it-banco", "u-gabriel", "Banqueta de madeira", "Altura 65 cm. Ótima para bancada da república.", "1503602642458-232111445657", 45, "CASA", "USADO"),
    item("it-planta", "u-gabriel", "Suculenta com vaso", "Fácil de cuidar, vaso de cerâmica incluso.", "1485955900006-10f4d324d411", 15, "CASA", "NOVO", 3),
    // Brechó da Lari
    item("it-notebook", "u-lari", "Notebook 13\" (2020)", "8 GB RAM, SSD 256 GB. Bateria boa, pequenas marcas de uso.", "1517336714731-489689fd1ca8", 2900, "ELETRONICOS", "USADO"),
    item("it-celular", "u-lari", "Smartphone 64 GB", "Desbloqueado, com capinha e película.", "1511707171634-5f897ff02aa9", 850, "ELETRONICOS", "USADO"),
    item("it-relogio", "u-lari", "Smartwatch 40 mm", "Monitor cardíaco e GPS. Pulseira extra.", "1546868871-7041f2a55e12", 480, "ELETRONICOS", "USADO"),
    item("it-camiseta", "u-lari", "Camiseta básica branca (M)", "100% algodão, nunca usada.", "1521572163474-6864f9cf17ab", 25, "ROUPAS", "NOVO", 2),
    item("it-jaqueta", "u-lari", "Jaqueta de couro sintético (P)", "Forro interno, usada poucas vezes.", "1551028719-00167b16eac5", 110, "ROUPAS", "USADO"),
    item("it-tenis", "u-lari", "Tênis de corrida nº 40", "Muito leve, usado em 3 corridas.", "1542291026-7eec264c27ff", 180, "ROUPAS", "USADO"),
  ];

  const reserva = (
    id: string,
    produtoId: string,
    clienteId: string,
    vendedorId: string,
    quantidade: number,
    preco: number,
    pontoId: string,
    status: Reserva["status"],
    criadaHaMin: number,
    horarioEmMin: number,
    observacao?: string,
  ): Reserva => ({
    id,
    produtoId,
    clienteId,
    vendedorId,
    quantidade,
    precoUnitario: preco,
    pontoDeRetiradaId: pontoId,
    horario: iso(agora + horarioEmMin * min),
    observacao,
    status,
    criadaEm: iso(agora - criadaHaMin * min),
    expiraEm: iso(agora - criadaHaMin * min + 2 * h),
    atualizadaEm: iso(agora - Math.max(criadaHaMin - 5, 0) * min),
    canceladaPor: status === StatusReserva.CANCELADA ? "CLIENTE" : undefined,
  });

  const reservas: Reserva[] = [
    reserva("r-1", "pr-cookie", "u-lucas", "u-ju", 2, 6, "p-ju-1", StatusReserva.PENDENTE, 18, 90, "Se tiver, quero os mais assadinhos 😄"),
    reserva("r-2", "pr-penne", "u-lucas", "u-pedro", 1, 18, "p-pe-1", StatusReserva.CONFIRMADA, 55, 150),
    reserva("r-3", "pr-latte", "u-lucas", "u-bia", 1, 9, "p-bi-1", StatusReserva.CONCLUIDA, 60 * 26, -60 * 24),
    reserva("r-4", "pr-burger", "u-lucas", "u-rafa", 1, 22, "p-ra-1", StatusReserva.CANCELADA, 60 * 50, -60 * 48),
    reserva("r-5", "pr-brownie", "u-carol", "u-ju", 3, 7, "p-ju-2", StatusReserva.PENDENTE, 7, 120),
    reserva("r-6", "pr-pote", "u-rafa", "u-ju", 1, 14, "p-ju-1", StatusReserva.CONFIRMADA, 40, 60),
    reserva("r-7", "pr-bolo", "u-pedro", "u-ju", 2, 9, "p-ju-1", StatusReserva.CONCLUIDA, 60 * 6, -60 * 3),
  ];

  const msg = (id: string, autorId: string, texto: string, haMin: number, lida: boolean) => ({
    id,
    autorId,
    texto,
    enviadaEm: iso(agora - haMin * min),
    lida,
  });

  const conversas: Conversa[] = [
    {
      id: "c-1",
      participantes: ["u-lucas", "u-ju"],
      contexto: { tipo: "RESERVA", reservaId: "r-1" },
      mensagens: [
        msg("m-1", "u-lucas", "Oi Ju! Fiz a reserva de 2 cookies 🍪", 17, true),
        msg("m-2", "u-ju", "Oii! Vi aqui, já já confirmo. Te entrego no hall do Bloco A, pode ser?", 12, false),
      ],
      atualizadaEm: iso(agora - 12 * min),
    },
    {
      id: "c-2",
      participantes: ["u-lucas", "u-lari"],
      contexto: { tipo: "PRODUTO", produtoId: "it-notebook" },
      mensagens: [
        msg("m-3", "u-lucas", "Oi! O notebook ainda está disponível?", 60 * 3, true),
        msg("m-4", "u-lari", "Está sim! Posso levar na sala de estudos amanhã pra você testar.", 60 * 2.8, true),
        msg("m-5", "u-lucas", "Fechado, passo lá umas 15h.", 60 * 2.7, true),
      ],
      atualizadaEm: iso(agora - 60 * 2.7 * min),
    },
    {
      id: "c-3",
      participantes: ["u-carol", "u-ju"],
      contexto: { tipo: "RESERVA", reservaId: "r-5" },
      mensagens: [msg("m-6", "u-carol", "Oi Ju, reservei 3 brownies pra levar pro grupo de estudos!", 6, false)],
      atualizadaEm: iso(agora - 6 * min),
    },
  ];

  return { versao: VERSAO_BANCO, usuarios, produtos, reservas, conversas };
}
