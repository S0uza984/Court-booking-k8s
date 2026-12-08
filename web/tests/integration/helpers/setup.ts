import fs from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import { obterPool } from "@/lib/db";

type CookieArmazenado = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

const jarCookies = new Map<string, CookieArmazenado>();

/**
 * Limpa o armazenamento simulado de cookies entre cenarios de teste.
 */
export function limparCookiesTeste(): void {
  jarCookies.clear();
}

/**
 * Le um cookie gravado pelos handlers de autenticacao durante o teste.
 */
export function obterCookieTeste(nome: string): CookieArmazenado | undefined {
  return jarCookies.get(nome);
}

/**
 * Retorna a implementacao compativel com `cookies()` de `next/headers`
 * mantendo a assinatura e verificacao reais de JWT de `@/lib/sessao`.
 */
export function criarMockCookies() {
  return async () => ({
    get(nome: string) {
      const item = jarCookies.get(nome);
      return item ? { name: item.name, value: item.value } : undefined;
    },
    set(nome: string, valor: string, options?: Record<string, unknown>) {
      jarCookies.set(nome, { name: nome, value: valor, options });
    },
    delete(nome: string) {
      jarCookies.delete(nome);
    },
  });
}

function lerConfigBanco() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;

  if (!DB_HOST || !DB_NAME || !DB_USER || DB_PASSWORD === undefined || DB_PASSWORD === "") {
    throw new Error(
      "Variaveis de banco ausentes para os testes de integracao. Confira DB_HOST, DB_NAME, DB_USER e DB_PASSWORD.",
    );
  }

  return {
    host: DB_HOST,
    port: Number(DB_PORT ?? 3306),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
  };
}

/**
 * Garante que o banco configurado existe e que as tabelas de `db/schema.sql`
 * foram criadas antes da execucao dos testes de integracao.
 */
export async function garantirSchemaMySql(): Promise<void> {
  const config = lerConfigBanco();
  const caminhoSchema = path.resolve(__dirname, "../../../../db/schema.sql");
  const sqlSchema = await fs.readFile(caminhoSchema, "utf8");

  let conexao: mysql.Connection | undefined;
  try {
    conexao = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      multipleStatements: true,
    });
    await conexao.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\``);
    await conexao.query(`USE \`${config.database}\``);
    await conexao.query(sqlSchema);
  } catch (erro) {
    // Se o usuario nao tiver permissao para CREATE DATABASE, tenta conectar direto ao banco alvo.
    if (conexao) {
      await conexao.end().catch(() => undefined);
      conexao = undefined;
    }

    try {
      conexao = await mysql.createConnection({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        multipleStatements: true,
      });
      await conexao.query(sqlSchema);
    } catch (erroSchema) {
      throw erroSchema instanceof Error ? erroSchema : erro;
    }
  } finally {
    if (conexao) {
      await conexao.end();
    }
  }
}

/**
 * Fecha o pool global de `@/lib/db` ao final da suite para o Vitest encerrar sem pendencias.
 */
export async function encerrarPoolTeste(): Promise<void> {
  const globalParaPool = globalThis as typeof globalThis & {
    poolMySql?: mysql.Pool;
  };

  if (globalParaPool.poolMySql) {
    await globalParaPool.poolMySql.end();
    globalParaPool.poolMySql = undefined;
  } else {
    // Caso o pool tenha sido criado por outro modulo, garante encerramento limpo.
    try {
      await obterPool().end();
    } catch {
      // Ignora se o pool nao chegou a ser inicializado.
    }
  }
}

/**
 * Gera um identificador unico por execucao para isolar registros de teste no MySQL.
 */
export function sufixoUnico(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
