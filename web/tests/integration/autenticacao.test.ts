import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2";

vi.mock("next/headers", async () => {
  const { criarMockCookies } = await import("./helpers/setup");
  return { cookies: criarMockCookies() };
});

import { pool } from "@/lib/db";
import { COOKIE_SESSAO, lerSessao } from "@/lib/sessao";
import { POST as cadastrarUsuario } from "@/app/api/auth/cadastro/route";
import { POST as autenticarUsuario } from "@/app/api/auth/login/route";
import { POST as encerrarLogin } from "@/app/api/auth/logout/route";
import {
  encerrarPoolTeste,
  garantirSchemaMySql,
  limparCookiesTeste,
  obterCookieTeste,
  sufixoUnico,
} from "./helpers/setup";

type LinhaUsuario = RowDataPacket & {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  telefone: string | null;
  papel: "cliente" | "admin";
};

function criarRequisicaoJson(url: string, corpo: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

describe("Integração: Autenticação (cadastro, login, sessão JWT e MySQL)", () => {
  const emailsCriados: string[] = [];

  beforeAll(async () => {
    await garantirSchemaMySql();
  });

  beforeEach(() => {
    limparCookiesTeste();
  });

  afterAll(async () => {
    if (emailsCriados.length > 0) {
      const placeholders = emailsCriados.map(() => "?").join(", ");
      await pool.execute(
        `DELETE FROM usuario WHERE email IN (${placeholders})`,
        emailsCriados,
      );
    }
    await encerrarPoolTeste();
  });

  it("cadastra cliente no MySQL com senha em bcrypt, papel forçado e cookie JWT válido", async () => {
    const idExecucao = sufixoUnico();
    const emailOriginal = `Cliente.${idExecucao}@Test.Local`;
    const emailNormalizado = emailOriginal.toLowerCase();
    const senha = "SenhaSegura123";
    emailsCriados.push(emailNormalizado);

    const resposta = await cadastrarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/cadastro", {
        nome: "  Maria Teste  ",
        email: emailOriginal,
        telefone: "(19) 98888-7777",
        senha,
        papel: "admin", // deve ser ignorado pelo endpoint
      }),
    );

    expect(resposta.status).toBe(201);
    const json = await resposta.json();
    expect(json).toEqual({
      id: expect.any(Number),
      nome: "Maria Teste",
      papel: "cliente",
    });

    const [linhas] = await pool.execute<LinhaUsuario[]>(
      `SELECT id, nome, email, senha_hash, telefone, papel
         FROM usuario
        WHERE id = ?`,
      [json.id],
    );

    expect(linhas).toHaveLength(1);
    const usuario = linhas[0];
    expect(usuario.nome).toBe("Maria Teste");
    expect(usuario.email).toBe(emailNormalizado);
    expect(usuario.telefone).toBe("(19) 98888-7777");
    expect(usuario.papel).toBe("cliente");
    expect(usuario.senha_hash).not.toBe(senha);
    expect(await bcrypt.compare(senha, usuario.senha_hash)).toBe(true);

    const cookie = obterCookieTeste(COOKIE_SESSAO);
    expect(cookie?.value).toBeTruthy();
    expect(await lerSessao()).toEqual({ id: json.id, papel: "cliente" });
  });

  it("retorna 409 ao tentar cadastrar e-mail já existente (UNIQUE uq_usuario_email)", async () => {
    const email = `duplicado.${sufixoUnico()}@test.local`;
    emailsCriados.push(email);

    const primeiro = await cadastrarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/cadastro", {
        nome: "Primeiro Cadastro",
        email,
        senha: "SenhaValida123",
      }),
    );
    expect(primeiro.status).toBe(201);

    limparCookiesTeste();

    const duplicado = await cadastrarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/cadastro", {
        nome: "Segundo Cadastro",
        email: email.toUpperCase(),
        senha: "OutraSenha123",
      }),
    );

    expect(duplicado.status).toBe(409);
    expect(await duplicado.json()).toEqual({
      erro: "Este e-mail ja esta cadastrado.",
    });
    expect(await lerSessao()).toBeNull();
  });

  it("autentica usuário válido no MySQL, rejeita senha incorreta e limpa sessão no logout", async () => {
    const email = `login.${sufixoUnico()}@test.local`;
    const senha = "MinhaSenha99";
    emailsCriados.push(email);

    const cadastro = await cadastrarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/cadastro", {
        nome: "Carlos Login",
        email,
        senha,
      }),
    );
    expect(cadastro.status).toBe(201);
    const { id } = await cadastro.json();

    limparCookiesTeste();

    const loginInvalido = await autenticarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/login", {
        email,
        senha: "SenhaErrada00",
      }),
    );
    expect(loginInvalido.status).toBe(401);
    expect(await loginInvalido.json()).toEqual({
      erro: "E-mail ou senha incorretos.",
    });
    expect(await lerSessao()).toBeNull();

    const loginValido = await autenticarUsuario(
      criarRequisicaoJson("http://localhost:3000/api/auth/login", {
        email: `  ${email.toUpperCase()}  `,
        senha,
      }),
    );
    expect(loginValido.status).toBe(200);
    const dadosLogin = await loginValido.json();
    expect(dadosLogin).toEqual({
      id,
      nome: "Carlos Login",
      papel: "cliente",
    });
    expect(dadosLogin.senha_hash).toBeUndefined();
    expect(await lerSessao()).toEqual({ id, papel: "cliente" });

    const logout = await encerrarLogin();
    expect(logout.status).toBe(200);
    expect(await logout.json()).toEqual({ ok: true });
    expect(await lerSessao()).toBeNull();
  });
});
