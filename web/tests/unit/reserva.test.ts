import { describe, it, expect } from "vitest";
import { calcularHoraFim } from "@/lib/reserva";

describe("calcularHoraFim", () => {
  it("adiciona 1 hora a um horário válido com zero à esquerda", () => {
    expect(calcularHoraFim("08:00")).toBe("09:00:00");
    expect(calcularHoraFim("09:00:00")).toBe("10:00:00");
  });

  it("adiciona 1 hora a horários vespertinos e noturnos", () => {
    expect(calcularHoraFim("14:00")).toBe("15:00:00");
    expect(calcularHoraFim("22:00")).toBe("23:00:00");
  });

  it("rejeita reserva às 23:00 para não gerar 24:00:00", () => {
    expect(calcularHoraFim("23:00")).toBeNull();
    expect(calcularHoraFim("23:00:00")).toBeNull();
  });

  it("rejeita formatos ou horas inválidas", () => {
    expect(calcularHoraFim("")).toBeNull();
    expect(calcularHoraFim("abc")).toBeNull();
    expect(calcularHoraFim("-01:00")).toBeNull();
    expect(calcularHoraFim("25:00")).toBeNull();
  });
});