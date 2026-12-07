export function validarCadastro(corpo: unknown): string | null {
  const { nome, email, telefone, senha } = (corpo ?? {}) as Record<
    string,
    unknown
  >;

  if (typeof nome !== "string" || nome.trim().length < 3) {
    return "Informe o nome completo.";
  }

  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "E-mail invalido.";
  }

  if (typeof senha !== "string" || senha.length < 8) {
    return "A senha precisa ter ao menos 8 caracteres.";
  }

  if (telefone !== undefined && typeof telefone !== "string") {
    return "Telefone invalido.";
  }

  return null;
}