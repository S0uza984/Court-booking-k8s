import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

vi.mock("next/headers", async () => {
  const { criarMockCookies } = await import("./helpers/setup");
  return { cookies: criarMockCookies() };
});

import { pool } from "@/lib/db";
import { criarSessao } from "@/lib/sessao";
import { GET as listarQuadras, POST as criarQuadra } from "@/app/api/admin/quadras/route";
import {
  DELETE as excluirQuadra,
  PUT as atualizarQuadra,
} from "@/app/api/admin/quadras/[id]/route";
import {
  encerrarPoolTeste,
  garantirSchemaMySql,
  limparCookiesTeste,
  sufixoUnico,
} from "./helpers/setup";

type LinhaQuadra = RowDataPacket & {
  id: number;
  nome: string;
  modalidade: string;
  coberta: number;
  valor_hora: string;
  ativa: number;
};

const HASH_FIXTURE = "$2b$12$" + "a".repeat(53);

function requisicaoJson(metodo: "POST" | "PUT", url: string, corpo: unknown): Request {
  return new Request(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

describe("Integração: CRUD de Quadras (permissões, unicidade e integridade referencial)", () => {
  let adminId: number;
  let clienteId: number;
  const quadrasCriadas: number[] = [];

  beforeAll(async () => {
    await garantirSchemaMySql();
    const idExecucao = sufixoUnico();

    const [resAdmin] = await pool.execute<ResultSetHeader>(
      `INSERT INTO usuario (nome, email, senha_hash, papel) VALUES (?, ?, ?, 'admin')`,
      ["Admin Integração", `admin-${idExecucao}@test.local`, HASH_FIXTURE],
    );
    adminId = resAdmin.insertId;

    const [resCliente] = await pool.execute<ResultSetHeader>(
      `INSERT INTO usuario (nome, email, senha_hash, papel) VALUES (?, ?, ?, 'cliente')`,
      ["Cliente Comum", `cliente-q-${idExecucao}@test.local`, HASH_FIXTURE],
    );
    clienteId = resCliente.insertId;
  });

  beforeEach(() => {
    limparCookiesTeste();
  });

  afterAll(async () => {
    if (quadrasCriadas.length > 0) {
      const placeholders = quadrasCriadas.map(() => "?").join(", ");
      await pool.execute(
        `DELETE FROM reserva WHERE quadra_id IN (${placeholders})`,
        quadrasCriadas,
      );
      await pool.execute(
        `DELETE FROM quadra WHERE id IN (${placeholders})`,
        quadrasCriadas,
      );
    }
    const idsUsuarios = [adminId, clienteId].filter(Boolean);
    if (idsUsuarios.length > 0) {
      const placeholders = idsUsuarios.map(() => "?").join(", ");
      await pool.execute(`DELETE FROM usuario WHERE id IN (${placeholders})`, idsUsuarios);
    }
    await encerrarPoolTeste();
  });

  it("bloqueia operações administrativas para clientes (403) e permite criação/listagem para admin", async () => {
    const nomeQuadra = `Quadra CRUD ${sufixoUnico()}`;

    await criarSessao(clienteId, "cliente");
    const negadoPost = await criarQuadra(
      requisicaoJson("POST", "http://localhost:3000/api/admin/quadras", {
        nome: nomeQuadra,
        modalidade: "futsal",
        coberta: true,
        valor_hora: 110,
      }),
    );
    expect(negadoPost.status).toBe(403);

    limparCookiesTeste();
    await criarSessao(adminId, "admin");

    const criada = await criarQuadra(
      requisicaoJson("POST", "http://localhost:3000/api/admin/quadras", {
        nome: `  ${nomeQuadra}  `,
        modalidade: "futsal",
        coberta: true,
        valor_hora: 110.5,
      }),
    );

    expect(criada.status).toBe(201);
    const { id } = await criada.json();
    quadrasCriadas.push(id);

    const listagem = await listarQuadras();
    expect(listagem.status).toBe(200);
    const quadras = (await listagem.json()) as Array<{
      id: number;
      nome: string;
      modalidade: string;
      coberta: boolean;
      valor_hora: number;
      ativa: boolean;
    }>;

    const encontrada = quadras.find((q) => q.id === id);
    expect(encontrada).toEqual({
      id,
      nome: nomeQuadra,
      modalidade: "futsal",
      coberta: true,
      valor_hora: 110.5,
      ativa: true,
    });
  });

  it("rejeita nome duplicado (erro 1062) e atualiza dados da quadra via PUT", async () => {
    const sufixo = sufixoUnico();
    const nomeInicial = `Quadra Update ${sufixo}`;
    const nomeAtualizado = `Quadra Atualizada ${sufixo}`;

    await criarSessao(adminId, "admin");

    const resCriar = await criarQuadra(
      requisicaoJson("POST", "http://localhost:3000/api/admin/quadras", {
        nome: nomeInicial,
        modalidade: "volei",
        coberta: false,
        valor_hora: 75,
      }),
    );
    expect(resCriar.status).toBe(201);
    const { id } = await resCriar.json();
    quadrasCriadas.push(id);

    const resDuplicada = await criarQuadra(
      requisicaoJson("POST", "http://localhost:3000/api/admin/quadras", {
        nome: nomeInicial,
        modalidade: "volei",
        coberta: false,
        valor_hora: 75,
      }),
    );
    expect(resDuplicada.status).toBe(409);

    const resAtualizar = await atualizarQuadra(
      requisicaoJson("PUT", `http://localhost:3000/api/admin/quadras/${id}`, {
        nome: nomeAtualizado,
        modalidade: "basquete",
        coberta: true,
        valor_hora: 130,
        ativa: false,
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );
    expect(resAtualizar.status).toBe(200);

    const [linhas] = await pool.execute<LinhaQuadra[]>(
      `SELECT id, nome, modalidade, coberta, valor_hora, ativa FROM quadra WHERE id = ?`,
      [id],
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].nome).toBe(nomeAtualizado);
    expect(linhas[0].modalidade).toBe("basquete");
    expect(Boolean(linhas[0].coberta)).toBe(true);
    expect(Number(linhas[0].valor_hora)).toBe(130);
    expect(Boolean(linhas[0].ativa)).toBe(false);
  });

  it("impede exclusão de quadra com reserva vinculada (FK 1451) e exclui após liberar dependência", async () => {
    const nomeQuadra = `Quadra FK ${sufixoUnico()}`;
    await criarSessao(adminId, "admin");

    const resCriar = await criarQuadra(
      requisicaoJson("POST", "http://localhost:3000/api/admin/quadras", {
        nome: nomeQuadra,
        modalidade: "beach_tennis",
        coberta: false,
        valor_hora: 90,
      }),
    );
    expect(resCriar.status).toBe(201);
    const { id: quadraId } = await resCriar.json();
    quadrasCriadas.push(quadraId);

    const [resReserva] = await pool.execute<ResultSetHeader>(
      `INSERT INTO reserva (usuario_id, quadra_id, data_reserva, hora_inicio, hora_fim, status)
       VALUES (?, ?, '2027-09-01', '09:00:00', '10:00:00', 'confirmada')`,
      [clienteId, quadraId],
    );

    const deleteComVinculo = await excluirQuadra(
      new Request(`http://localhost:3000/api/admin/quadras/${quadraId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(quadraId) }) },
    );
    expect(deleteComVinculo.status).toBe(409);

    const [aindaExiste] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM quadra WHERE id = ?`,
      [quadraId],
    );
    expect(aindaExiste).toHaveLength(1);

    await pool.execute(`DELETE FROM reserva WHERE id = ?`, [resReserva.insertId]);

    const deleteLimpo = await excluirQuadra(
      new Request(`http://localhost:3000/api/admin/quadras/${quadraId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(quadraId) }) },
    );
    expect(deleteLimpo.status).toBe(200);

    const [aposExclusao] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM quadra WHERE id = ?`,
      [quadraId],
    );
    expect(aposExclusao).toHaveLength(0);
  });
});
