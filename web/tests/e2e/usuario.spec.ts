import { expect, test } from "@playwright/test";
import {
  CREDENCIAIS,
  dataFuturaIso,
  fazerLogin,
  formatarIsoParaBr,
} from "./helpers";

const QUADRA_ALVO = "Quadra 1 - Saibro";

test.describe("Fluxo E2E do Usuário (Cliente)", () => {
  test("cliente faz login, escolhe quadra e horário, e a reserva aparece na lista", async ({
    page,
  }) => {
    // 1. Login com conta de cliente do seed.sql
    await fazerLogin(page, CREDENCIAIS.cliente.email, CREDENCIAIS.cliente.senha);
    await expect(page).toHaveURL(/\/cliente$/);
    await expect(
      page.getByRole("heading", { name: "Minhas reservas" }),
    ).toBeVisible();

    // 2. Navegar para a tela de nova reserva
    await page.getByRole("link", { name: "Reservar quadra" }).click();
    await expect(page).toHaveURL(/\/cliente\/reservar$/);
    await expect(
      page.getByRole("heading", { name: "Reservar Quadra" }),
    ).toBeVisible();

    // 3. Selecionar a quadra
    await page.getByRole("heading", { name: QUADRA_ALVO }).click();
    const campoData = page.locator('input[type="date"]');
    await expect(campoData).toBeVisible();

    // 4. Escolher uma data futura com horario disponivel
    let dataEscolhidaIso = "";
    let horaEscolhida = "";

    for (let offset = 1; offset <= 7; offset += 1) {
      const candidataIso = dataFuturaIso(offset);

      await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/reservas") &&
            res.request().method() === "GET" &&
            res.status() === 200,
        ),
        campoData.fill(candidataIso),
      ]);

      await expect(page.getByText("Horários disponíveis:")).toBeVisible();

      const botoesDisponiveis = page
        .locator("button:not([disabled])")
        .filter({ hasText: /^\d{2}:00$/ });

      if ((await botoesDisponiveis.count()) > 0) {
        const primeiroHorario = botoesDisponiveis.first();
        horaEscolhida = (await primeiroHorario.innerText()).trim();
        dataEscolhidaIso = candidataIso;
        await primeiroHorario.click();
        break;
      }
    }

    expect(dataEscolhidaIso).not.toBe("");
    expect(horaEscolhida).toMatch(/^\d{2}:00$/);

    const dataBr = formatarIsoParaBr(dataEscolhidaIso);
    const horaFimEsperada = `${String(Number(horaEscolhida.slice(0, 2)) + 1).padStart(2, "0")}:00`;

    // 5. Conferir resumo e confirmar reserva
    await expect(
      page.getByRole("heading", { name: "Resumo da Reserva" }),
    ).toBeVisible();
    await expect(page.getByText(`${QUADRA_ALVO} (`)).toBeVisible();
    await expect(page.getByText(dataBr)).toBeVisible();
    await expect(
      page.getByText(`${horaEscolhida} às ${horaFimEsperada}`),
    ).toBeVisible();

    const [respostaCriacao, dialogo] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/reservas") &&
          res.request().method() === "POST",
      ),
      page.waitForEvent("dialog"),
      page.getByRole("button", { name: "Confirmar Reserva" }).click(),
    ]);

    const mensagemAlerta = dialogo.message();
    await dialogo.accept();

    expect(respostaCriacao.status()).toBe(201);
    expect(mensagemAlerta).toContain("Reserva confirmada com sucesso!");

    // O horario recem-reservado deve ficar bloqueado na grade
    await expect(
      page.locator("button").filter({ hasText: horaEscolhida }).first(),
    ).toBeDisabled();

    // 6. Voltar para "Minhas reservas" e confirmar que a reserva aparece na lista
    await page.getByRole("link", { name: "Minhas reservas" }).click();
    await expect(page).toHaveURL(/\/cliente$/);

    const linhaReserva = page
      .locator("tbody tr")
      .filter({ hasText: QUADRA_ALVO })
      .filter({ hasText: dataBr })
      .filter({ hasText: `${horaEscolhida} às ${horaFimEsperada}` })
      .filter({ hasText: "Confirmada" });

    await expect(linhaReserva.first()).toBeVisible();
  });
});
