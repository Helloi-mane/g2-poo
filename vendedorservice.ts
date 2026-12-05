import {
  usuario,
  produto,
  comida,
  transacao,
  horario,
  mercado
} from "./classes.ts";


export interface ResultadoOperacao<T = void> {
  sucesso: boolean;
  mensagem: string;
  dados?: T;
}

export interface CriarProdutoDTO {
  nome: string;
  preco: number;
  quantidade: number;
  horario_inicio: horario;
  horario_final: horario;
  ponto_venda?: string;
  tipo?: string;
}

export interface EditarProdutoDTO {
  nome?: string;
  preco?: number;
  quantidade?: number;
  horario_inicio?: horario;
  horario_final?: horario;
  ponto_venda?: string;
  pausado?: boolean;
  tipo?: string;
}

export interface ResumoVendedorDTO {
  totalProdutos: number;
  produtosAtivos: number;
  produtosPausados: number;
  reservasPendentes: number;
  reservasAceitas: number;
  vendasConcluidas: number;
}


export class VendedorService {
  constructor(
    private mercado: mercado,
    private aoAlterarEstado?: () => void // Gancho de persistência (JSON / SQLite)
  ) {}

  // --- Helpers internos de resolução e validação ---

  private notificarAlteracao(): void {
    this.aoAlterarEstado?.();
  }

  private resolverUsuario(vendedorOuId: usuario | string): usuario | undefined {
    const id = typeof vendedorOuId === "string" ? vendedorOuId : vendedorOuId.id_user;
    return this.mercado.usuarios.find(u => u.id_user === id);
  }

  private resolverProdutoDoVendedor(
    vendedorId: string,
    produtoOuId: produto | string
  ): { item?: produto; erro?: string } {
    const idProd = typeof produtoOuId === "string" ? produtoOuId : produtoOuId.id_produto;
    const item = this.mercado.produtos.find(p => p.id_produto === idProd);

    if (!item) return { erro: "Produto não encontrado no catálogo." };
    if (item.vendedor.id_user !== vendedorId) {
      return { erro: "Acesso negado: este produto pertence a outro vendedor." };
    }
    return { item };
  }

  private resolverReservaDoVendedor(
    vendedor: usuario,
    transacaoOuId: transacao | string
  ): { reserva?: transacao; erro?: string } {
    const idTx = typeof transacaoOuId === "string" ? transacaoOuId : transacaoOuId.id_transaction;
    const reserva = vendedor.transacoes_vendedor.find(t => t.id_transaction === idTx);

    if (!reserva) return { erro: "Reserva não encontrada para este vendedor." };
    return { reserva };
  }

  private horarioValido(inicio: horario, fim: horario): boolean {
    const minInicio = inicio.horas * 60 + inicio.minutos;
    const minFim = fim.horas * 60 + fim.minutos;
    return (
      inicio.horas >= 0 && inicio.horas <= 23 &&
      fim.horas >= 0 && fim.horas <= 23 &&
      inicio.minutos >= 0 && inicio.minutos <= 59 &&
      fim.minutos >= 0 && fim.minutos <= 59 &&
      minFim > minInicio
    );
  }

  // --- Consultas (Read) ---

  listarMeusProdutos(vendedorOuId: usuario | string): produto[] {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return [];
    return this.mercado.produtos.filter(p => p.vendedor.id_user === vendedor.id_user);
  }

  listarReservasRecebidas(vendedorOuId: usuario | string): transacao[] {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return [];
    return [...vendedor.transacoes_vendedor];
  }

  obterResumoDashboard(vendedorOuId: usuario | string): ResultadoOperacao<ResumoVendedorDTO> {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const meusProdutos = this.listarMeusProdutos(vendedor);
    const reservas = vendedor.transacoes_vendedor;

    return {
      sucesso: true,
      mensagem: "Resumo carregado com sucesso.",
      dados: {
        totalProdutos: meusProdutos.length,
        produtosAtivos: meusProdutos.filter(p => !p.pausado && p.quantidade > 0).length,
        produtosPausados: meusProdutos.filter(p => p.pausado).length,
        reservasPendentes: reservas.filter(r => !r.confirmacao_vendedor).length,
        reservasAceitas: reservas.filter(r => r.confirmacao_vendedor).length,
        vendasConcluidas: vendedor.numero_de_vendas
      }
    };
  }

  // --- Gestão de Produtos (Write) ---

  cadastrarProduto(
    vendedorOuId: usuario | string,
    dados: CriarProdutoDTO
  ): ResultadoOperacao<produto> {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    if (!dados.nome || dados.nome.trim().length < 2) {
      return { sucesso: false, mensagem: "O nome do produto deve ter pelo menos 2 caracteres." };
    }
    if (Number.isNaN(dados.preco) || dados.preco < 0) {
      return { sucesso: false, mensagem: "O preço informado é inválido." };
    }
    if (!Number.isInteger(dados.quantidade) || dados.quantidade < 0) {
      return { sucesso: false, mensagem: "A quantidade deve ser um inteiro maior ou igual a zero." };
    }
    if (!this.horarioValido(dados.horario_inicio, dados.horario_final)) {
      return { sucesso: false, mensagem: "Horário inválido: o fim deve ser posterior ao início." };
    }

    const novoProduto = vendedor.criar_produto(
      dados.nome.trim(),
      dados.preco,
      dados.quantidade,
      dados.horario_inicio,
      dados.horario_final,
      dados.tipo?.trim() || undefined
    );

    if (dados.ponto_venda && dados.ponto_venda.trim() !== "") {
      novoProduto.ponto_venda = dados.ponto_venda.trim();
    }

    this.mercado.produtos.push(novoProduto);
    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: `Produto "${novoProduto.nome}" cadastrado com sucesso!`,
      dados: novoProduto
    };
  }

  editarProduto(
    vendedorOuId: usuario | string,
    produtoOuId: produto | string,
    dados: EditarProdutoDTO
  ): ResultadoOperacao<produto> {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { item, erro } = this.resolverProdutoDoVendedor(vendedor.id_user, produtoOuId);
    if (!item) return { sucesso: false, mensagem: erro! };

    if (dados.nome !== undefined) {
      if (dados.nome.trim().length < 2) {
        return { sucesso: false, mensagem: "O nome deve ter pelo menos 2 caracteres." };
      }
      item.nome = dados.nome.trim();
    }

    if (dados.preco !== undefined) {
      if (Number.isNaN(dados.preco) || dados.preco < 0) {
        return { sucesso: false, mensagem: "Preço inválido." };
      }
      item.preco = dados.preco;
    }

    if (dados.quantidade !== undefined) {
      if (!Number.isInteger(dados.quantidade) || dados.quantidade < 0) {
        return { sucesso: false, mensagem: "Estoque inválido." };
      }
      item.quantidade = dados.quantidade;
    }

    const novoInicio = dados.horario_inicio ?? item.horario_inicio;
    const novoFim = dados.horario_final ?? item.horario_final;
    if (dados.horario_inicio !== undefined || dados.horario_final !== undefined) {
      if (!this.horarioValido(novoInicio, novoFim)) {
        return { sucesso: false, mensagem: "Intervalo de horário inválido." };
      }
      item.horario_inicio = novoInicio;
      item.horario_final = novoFim;
    }

    if (dados.ponto_venda !== undefined) {
      if (dados.ponto_venda.trim() === "") {
        return { sucesso: false, mensagem: "O ponto de venda não pode ficar vazio." };
      }
      item.ponto_venda = dados.ponto_venda.trim();
    }

    if (dados.pausado !== undefined) {
      item.pausado = dados.pausado;
    }

    if (dados.tipo !== undefined && item instanceof comida) {
      if (dados.tipo.trim() === "") {
        return { sucesso: false, mensagem: "O tipo da comida não pode ficar vazio." };
      }
      item.tipo = dados.tipo.trim();
    }

    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: "Produto atualizado com sucesso!",
      dados: item
    };
  }

  alternarPausa(
    vendedorOuId: usuario | string,
    produtoOuId: produto | string
  ): ResultadoOperacao<produto> {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { item, erro } = this.resolverProdutoDoVendedor(vendedor.id_user, produtoOuId);
    if (!item) return { sucesso: false, mensagem: erro! };

    if (item.pausado && item.quantidade <= 0) {
      return {
        sucesso: false,
        mensagem: "Não é possível reativar um produto com estoque zerado."
      };
    }

    item.pausado = !item.pausado;
    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: item.pausado ? "Anúncio pausado." : "Anúncio reativado.",
      dados: item
    };
  }

  removerProduto(
    vendedorOuId: usuario | string,
    produtoOuId: produto | string
  ): ResultadoOperacao {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { item, erro } = this.resolverProdutoDoVendedor(vendedor.id_user, produtoOuId);
    if (!item) return { sucesso: false, mensagem: erro! };

    const temReservaAtiva = vendedor.transacoes_vendedor.some(
      t => t.produto.id_produto === item.id_produto
    );
    if (temReservaAtiva) {
      return {
        sucesso: false,
        mensagem: "Não é possível remover um produto com reservas ativas."
      };
    }

    const index = this.mercado.produtos.findIndex(p => p.id_produto === item.id_produto);
    this.mercado.produtos.splice(index, 1);
    this.notificarAlteracao();

    return { sucesso: true, mensagem: "Produto removido com sucesso!" };
  }

  atualizarEstoque(
    vendedorOuId: usuario | string,
    produtoOuId: produto | string,
    novaQtd: number
  ): ResultadoOperacao<produto> {
    return this.editarProduto(vendedorOuId, produtoOuId, { quantidade: novaQtd });
  }

  definirPontoVenda(
    vendedorOuId: usuario | string,
    produtoOuId: produto | string,
    local: string
  ): ResultadoOperacao<produto> {
    return this.editarProduto(vendedorOuId, produtoOuId, { ponto_venda: local });
  }

  // --- Gestão de Reservas ---

  aceitarReserva(
    vendedorOuId: usuario | string,
    transacaoOuId: transacao | string
  ): ResultadoOperacao<transacao> {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { reserva, erro } = this.resolverReservaDoVendedor(vendedor, transacaoOuId);
    if (!reserva) return { sucesso: false, mensagem: erro! };

    if (reserva.confirmacao_vendedor) {
      return { sucesso: false, mensagem: "Esta reserva já foi aceita anteriormente." };
    }

    reserva.confirmacao_vendedor = true;
    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: "Reserva aceita! Aguardando retirada no ponto de venda.",
      dados: reserva
    };
  }

  recusarOuCancelarReserva(
    vendedorOuId: usuario | string,
    transacaoOuId: transacao | string
  ): ResultadoOperacao {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { reserva, erro } = this.resolverReservaDoVendedor(vendedor, transacaoOuId);
    if (!reserva) return { sucesso: false, mensagem: erro! };

    vendedor.cancelar_reserva(reserva);
    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: "Reserva cancelada e itens devolvidos ao estoque."
    };
  }

  marcarComoRetirada(
    vendedorOuId: usuario | string,
    transacaoOuId: transacao | string
  ): ResultadoOperacao {
    const vendedor = this.resolverUsuario(vendedorOuId);
    if (!vendedor) return { sucesso: false, mensagem: "Vendedor não encontrado." };

    const { reserva, erro } = this.resolverReservaDoVendedor(vendedor, transacaoOuId);
    if (!reserva) return { sucesso: false, mensagem: erro! };

    if (!reserva.confirmacao_vendedor) {
      return {
        sucesso: false,
        mensagem: "Aceite a reserva antes de marcá-la como retirada."
      };
    }

    reserva.confirmacao_comprador = true;
    vendedor.confirmar_venda(reserva);
    this.notificarAlteracao();

    return {
      sucesso: true,
      mensagem: "Entrega confirmada e venda contabilizada com sucesso!"
    };
  }
}