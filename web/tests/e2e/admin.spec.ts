import { expect, test } from "@playwright/test";
import { CREDENCIAIS, fazerLogin } from "./helpers";

test.describe("Fluxo E2E do Administrador e Controle de Acesso", () => {
  test("cliente tenta abrir /admin e é barrado; admin faz login e vê o dashboard", async ({
    page,
  }) => {
    // 1. Sem sessao, /admin redireciona para /login
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);

    // 2. Cliente autenticado tenta acessar /admin e deve ser barrado
    await fazerLogin(page, CREDENCIAIS.cliente.email, CREDENCIAIS.cliente.senha);
    await expect(page).toHaveURL(/\/cliente$/);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/cliente$/);
    await expect(
      page.getByRole("heading", { name: "Minhas reservas" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Visão Geral do Clube" }),
    ).toHaveCount(0);

    // Endpoint administrativo tambem bloqueia cliente com 403
    const respostaApiAdmin = await page.request.get("/api/admin/estatisticas");
    expect(respostaApiAdmin.status()).toBe(403);

    // 3. Encerrar sessao do cliente antes de entrar como admin
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 4. Admin faz login e acessa o dashboard
    await fazerLogin(page, CREDENCIAIS.admin.email, CREDENCIAIS.admin.senha);
    await expect(page).toHaveURL(/\/admin$/);

    await expect(
      page.getByRole("heading", { name: "Visão Geral do Clube" }),
    ).toBeVisible();

    // Navegacao administrativa
    await expect(
      page.getByRole("link", { name: "Administração" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Quadras" })).toBeVisible();

    // KPIs principais do dashboard
    await expect(page.getByText("Faturamento (Mês Atual)")).toBeVisible();
    await expect(page.getByText("Reservas Confirmadas")).toBeVisible();
    await expect(page.getByText("Clientes Ativos")).toBeVisible();
    await expect(page.getByText("Quadras Ativas")).toBeVisible();

    // Graficos e agenda operacional
    await expect(
      page.getByRole("heading", { name: "Reservas nos Últimos 7 Dias" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Demanda por Esporte / Modalidade" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Horários Mais Frequentados" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Agenda de Reservas" }),
    ).toBeVisible();

    // 5. Navegar para a gestao de quadras do admin
    await page.getByRole("link", { name: "Quadras" }).click();
    await expect(page).toHaveURL(/\/admin\/quadras$/);
    await expect(
      page.getByRole("heading", { name: "Gerenciamento de Quadras" }),
    ).toBeVisible();
  });
});
