import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { lerSessao } from "@/lib/sessao";
import { calcularHoraFim } from "@/lib/reserva";

// ==========================================
// GET: Retorna os horários já ocupados
// ==========================================
export async function GET(requisicao: Request) {
  // Pega os parâmetros da URL (ex: /api/reservas?quadraId=1&data=2026-10-15)
  const { searchParams } = new URL(requisicao.url);
  const quadraId = searchParams.get("quadraId");
  const data = searchParams.get("data");

  if (!quadraId || !data) {
    return NextResponse.json({ erro: "Parâmetros quadraId e data são obrigatórios" }, { status: 400 });
  }

  try {
    const [linhas] = await pool.execute<RowDataPacket[]>(
      `SELECT hora_inicio 
       FROM reserva 
       WHERE quadra_id = ? 
         AND data_reserva = ? 
         AND status = 'confirmada'`,
      [quadraId, data]
    );

    const horariosOcupados = linhas.map((linha) => linha.hora_inicio);
    return NextResponse.json({ ocupados: horariosOcupados });
  } catch (erro) {
    console.error("Erro ao buscar horários:", erro);
    return NextResponse.json({ erro: "Erro interno do servidor" }, { status: 500 });
  }
}

// ==========================================
// POST: Cria uma nova reserva
// ==========================================
export async function POST(requisicao: Request) {
  const sessao = await lerSessao();
  if (!sessao) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  try {
    const corpo = await requisicao.json();
    const { quadraId, data, horaInicio } = corpo;

    if (!quadraId || !data || !horaInicio) {
      return NextResponse.json(
        { erro: "Dados incompletos (quadraId, data, horaInicio)" },
        { status: 400 }
      );
    }

    const horaFim = calcularHoraFim(horaInicio);
    if (!horaFim) {
      return NextResponse.json(
        { erro: "Horário de início inválido ou fora do horário de funcionamento." },
        { status: 400 }
      );
    }

    const [resultado] = await pool.execute<ResultSetHeader>(
      `INSERT INTO reserva (usuario_id, quadra_id, data_reserva, hora_inicio, hora_fim, status)
       VALUES (?, ?, ?, ?, ?, 'confirmada')`,
      [sessao.id, quadraId, data, horaInicio, horaFim]
    );

    return NextResponse.json(
      {
        mensagem: "Reserva criada com sucesso!",
        id: resultado.insertId,
      },
      { status: 201 }
    );
  } catch (erro: unknown) {
    if (
      typeof erro === "object" &&
      erro !== null &&
      "errno" in erro &&
      (erro as { errno: number }).errno === 1062
    ) {
      return NextResponse.json(
        { erro: "Este horário acabou de ser reservado por outra pessoa." },
        { status: 409 }
      );
    }

    console.error("Erro ao criar reserva:", erro);
    return NextResponse.json({ erro: "Erro ao salvar a reserva" }, { status: 500 });
  }
}