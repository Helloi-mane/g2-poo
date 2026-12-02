/** Erros de regra de negócio (seção 4). Mensagens já prontas para o usuário. */
export class ErroDominio extends Error {
  constructor(
    message: string,
    readonly codigo: string,
  ) {
    super(message);
    this.name = "ErroDominio";
  }
}

export class EmailInvalidoError extends ErroDominio {
  constructor() {
    super("Só são aceitos e-mails do domínio @unifesp.br.", "EMAIL_INVALIDO");
  }
}

export class EstoqueInsuficienteError extends ErroDominio {
  constructor(disponivel: number) {
    super(
      disponivel === 0 ? "Esse produto esgotou." : `Só restam ${disponivel} unidade${disponivel > 1 ? "s" : ""}.`,
      "ESTOQUE_INSUFICIENTE",
    );
  }
}

export class NaoAutorizadoError extends ErroDominio {
  constructor(mensagem = "Você não tem permissão para fazer isso.") {
    super(mensagem, "NAO_AUTORIZADO");
  }
}

export class NaoEncontradoError extends ErroDominio {
  constructor(oque: string) {
    super(`${oque} não encontrado.`, "NAO_ENCONTRADO");
  }
}

export class ConflitoHorarioError extends ErroDominio {
  constructor() {
    super("Esse horário se sobrepõe a outro ponto de venda no mesmo dia.", "CONFLITO_HORARIO");
  }
}

export function mensagemDeErro(e: unknown): string {
  if (e instanceof Error) return e.message;
  return "Algo deu errado. Tente novamente.";
}
