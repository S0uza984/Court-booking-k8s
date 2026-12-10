import { describe, it, expect } from "vitest";
import { validarCadastro } from "@/lib/validacao";

const dadosValidos = {
  nome: "Isabela Silva",
  email: "isabela@exemplo.com",
  telefone: "(19) 99999-9999",
  senha: "senhaSegura123",
};

describe("validarCadastro", () => {
  it("aceita dados válidos completos", () => {
    expect(validarCadastro(dadosValidos)).toBeNull();
  });

  it("aceita cadastro sem telefone (campo opcional)", () => {
    const semTelefone = {
      nome: dadosValidos.nome,
      email: dadosValidos.email,
      senha: dadosValidos.senha,
    };
    expect(validarCadastro(semTelefone)).toBeNull();
  });

  describe("validação de nome", () => {
    it("rejeita nome ausente ou não-string", () => {
      expect(validarCadastro({ ...dadosValidos, nome: undefined })).toBe(
        "Informe o nome completo.",
      );
      expect(validarCadastro({ ...dadosValidos, nome: 123 })).toBe(
        "Informe o nome completo.",
      );
    });

    it("rejeita nome com menos de 3 caracteres ou apenas espaços", () => {
      expect(validarCadastro({ ...dadosValidos, nome: "Jo" })).toBe(
        "Informe o nome completo.",
      );
      expect(validarCadastro({ ...dadosValidos, nome: "   " })).toBe(
        "Informe o nome completo.",
      );
    });
  });

  describe("validação de e-mail", () => {
    it("rejeita e-mail ausente ou mal formatado", () => {
      expect(validarCadastro({ ...dadosValidos, email: undefined })).toBe(
        "E-mail invalido.",
      );
      expect(validarCadastro({ ...dadosValidos, email: "isabela" })).toBe(
        "E-mail invalido.",
      );
      expect(validarCadastro({ ...dadosValidos, email: "isabela@" })).toBe(
        "E-mail invalido.",
      );
      expect(
        validarCadastro({ ...dadosValidos, email: "isabela@dominio" }),
      ).toBe("E-mail invalido.");
      expect(
        validarCadastro({ ...dadosValidos, email: "isabela @exemplo.com" }),
      ).toBe("E-mail invalido.");
    });
  });

  describe("validação de senha", () => {
    it("rejeita senha ausente ou com menos de 8 caracteres", () => {
      expect(validarCadastro({ ...dadosValidos, senha: undefined })).toBe(
        "A senha precisa ter ao menos 8 caracteres.",
      );
      expect(validarCadastro({ ...dadosValidos, senha: "1234567" })).toBe(
        "A senha precisa ter ao menos 8 caracteres.",
      );
    });

    it("aceita senha com exatamente 8 caracteres", () => {
      expect(validarCadastro({ ...dadosValidos, senha: "12345678" })).toBeNull();
    });
  });

  describe("validação de telefone e corpo", () => {
    it("rejeita telefone que não seja string (ex: número ou null)", () => {
      expect(validarCadastro({ ...dadosValidos, telefone: 19999999999 })).toBe(
        "Telefone invalido.",
      );
      expect(validarCadastro({ ...dadosValidos, telefone: null })).toBe(
        "Telefone invalido.",
      );
    });

    it("não quebra se o corpo for null ou undefined", () => {
      expect(validarCadastro(null)).toBe("Informe o nome completo.");
      expect(validarCadastro(undefined)).toBe("Informe o nome completo.");
    });
  });
});