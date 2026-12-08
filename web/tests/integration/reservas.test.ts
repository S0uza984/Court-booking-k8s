import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

vi.mock("next/headers", async () => {
  const { criarMockCookies } = await import("./helpers/setup");
  return { cookies: criarMockCookies() };
});

import { pool } from "@/lib/db";
import { criarSessao } from "@/lib/sessao";
import { GET as listarOcupados, POST as criarReserva } from "@/app/api/reservas/route";
import {
  encerrarPoolTeste,
  garantirSchemaMySql,
  limparCookiesTeste,
  sufixoUnico,
} from "./helpers/setup";

type LinhaReserva = RowDataPacket & {
  id: number;
  usuario_id: number;
  quadra_id: number;
  hora_inicio: string;
  hora_fim: string;
  status: "confirmada" | "cancelada";
  horario_ocupado: string | null;
};

const HASH_FIXTURE = "$2b$12$" + "a".repeat(53);

function requisicaoCriarReserva(corpo: unknown): Request {
  return new Request("http://localhost:3000/api/reservas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

describe("Integração: Reservas (persistência, concorrência 1062 e cancelamento no MySQL)", () => {
  let clienteAId: number;
  let clienteBId: number;
  let quadraId: number;

  beforeAll(async () => {
    await garantirSchemaMySql();
    const idExecucao = sufixoUnico();

    const [resUserA] = await pool.execute<ResultSetHeader>(
      `INSERT INTO usuario (nome, email, senha_hash, papel) VALUES (?, ?, ?, 'cliente')`,
      ["Cliente A Integração", `cliente-a-${idExecucao}@test.local`, HASH_FIXTURE],
    );
    clienteAId = resUserA.insertId;

    const [resUserB] = await pool.execute<ResultSetHeader>(
      `INSERT INTO usuario (nome, email, senha_hash, papel) VALUES (?, ?, ?, 'cliente')`,
      ["Cliente B Integração", `cliente-b-${idExecucao}@test.local`, HASH_FIXTURE],
    );
    clienteBId = resUserB.insertId;

    const [resQuadra] = await pool.execute<ResultSetHeader>(
      `INSERT INTO quadra (nome, modalidade, coberta, valor_hora, ativa) VALUES (?, 'tenis', TRUE, 85.00, TRUE)`,
      [`Quadra Reserva ${idExecucao}`],
    );
    quadraId = resQuadra.insertId;
  });

  beforeEach(() => {
    limparCookiesTeste();
  });

  afterAll(async () => {
    if (quadraId) {
      await pool.execute(`DELETE FROM reserva WHERE quadra_id = ?`, [quadraId]);
      await pool.execute(`DELETE FROM quadra WHERE id = ?`, [quadraId]);
    }
    const idsUsuarios = [clienteAId, clienteBId].filter(Boolean);
    if (idsUsuarios.length > 0) {
      const placeholders = idsUsuarios.map(() => "?").join(", ");
      await pool.execute(`DELETE FROM usuario WHERE id IN (${placeholders})`, idsUsuarios);
    }
    await encerrarPoolTeste();
  });

  it("bloqueia criação sem autenticação (401) e rejeita horário inválido às 23:00 (400)", async () => {
    const semSessao = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: "2027-06-15",
        horaInicio: "10:00",
      }),
    );
    expect(semSessao.status).toBe(401);

    await criarSessao(clienteAId, "cliente");

    const horarioInvalido = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: "2027-06-15",
        horaInicio: "23:00",
      }),
    );
    expect(horarioInvalido.status).toBe(400);

    const [linhas] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM reserva WHERE quadra_id = ? AND data_reserva = '2027-06-15'`,
      [quadraId],
    );
    expect(linhas).toHaveLength(0);
  });

  it("persiste reserva com hora_fim calculada e retorna horário ocupado no GET", async () => {
    const dataReserva = "2027-07-20";
    await criarSessao(clienteAId, "cliente");

    const resposta = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: dataReserva,
        horaInicio: "14:00",
      }),
    );

    expect(resposta.status).toBe(201);
    const json = await resposta.json();
    expect(json.id).toEqual(expect.any(Number));

    const [linhas] = await pool.execute<LinhaReserva[]>(
      `SELECT id, usuario_id, quadra_id, hora_inicio, hora_fim, status,
              DATE_FORMAT(horario_ocupado, '%Y-%m-%d') AS horario_ocupado
         FROM reserva
        WHERE id = ?`,
      [json.id],
    );

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      usuario_id: clienteAId,
      quadra_id: quadraId,
      hora_inicio: "14:00:00",
      hora_fim: "15:00:00",
      status: "confirmada",
      horario_ocupado: dataReserva,
    });

    const respostaGet = await listarOcupados(
      new Request(`http://localhost:3000/api/reservas?quadraId=${quadraId}&data=${dataReserva}`),
    );
    expect(respostaGet.status).toBe(200);
    expect(await respostaGet.json()).toEqual({ ocupados: ["14:00:00"] });
  });

  it("impede reserva duplicada via UNIQUE (erro 1062) e libera o horário após cancelamento", async () => {
    const dataReserva = "2027-08-10";

    // 1. Cliente A reserva 18:00
    await criarSessao(clienteAId, "cliente");
    const reservaA = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: dataReserva,
        horaInicio: "18:00",
      }),
    );
    expect(reservaA.status).toBe(201);
    const { id: reservaAId } = await reservaA.json();

    // 2. Cliente B tenta o mesmo horário -> MySQL uq_reserva_horario bloqueia com errno 1062 (409)
    limparCookiesTeste();
    await criarSessao(clienteBId, "cliente");
    const conflito = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: dataReserva,
        horaInicio: "18:00",
      }),
    );
    expect(conflito.status).toBe(409);
    expect(await conflito.json()).toEqual({
      erro: "Este horário acabou de ser reservado por outra pessoa.",
    });

    // 3. Cliente A cancela a reserva (mesmo UPDATE da Server Action em app/cliente/page.tsx)
    await pool.execute(
      `UPDATE reserva SET status = 'cancelada' WHERE id = ? AND usuario_id = ?`,
      [reservaAId, clienteAId],
    );

    const [linhasCanceladas] = await pool.execute<LinhaReserva[]>(
      `SELECT status, horario_ocupado FROM reserva WHERE id = ?`,
      [reservaAId],
    );
    expect(linhasCanceladas[0].status).toBe("cancelada");
    expect(linhasCanceladas[0].horario_ocupado).toBeNull();

    // 4. GET nao deve mais listar 18:00:00 como ocupado
    const ocupadosAposCancelamento = await listarOcupados(
      new Request(`http://localhost:3000/api/reservas?quadraId=${quadraId}&data=${dataReserva}`),
    );
    expect(await ocupadosAposCancelamento.json()).toEqual({ ocupados: [] });

    // 5. Cliente B agora consegue reservar o mesmo horario
    const reservaB = await criarReserva(
      requisicaoCriarReserva({
        quadraId,
        data: dataReserva,
        horaInicio: "18:00",
      }),
    );
    expect(reservaB.status).toBe(201);
  });
});
