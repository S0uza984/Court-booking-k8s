import { expect, type Page } from "@playwright/test";

export const CREDENCIAIS = {
  cliente: {
    email: process.env.E2E_CLIENT_EMAIL ?? "ana.souza@example.com",
    senha: process.env.E2E_CLIENT_PASSWORD ?? "cliente123",
  },
  admin: {
    email: process.env.E2E_ADMIN_EMAIL ?? "admin@example.com",
    senha: process.env.E2E_ADMIN_PASSWORD ?? "admin12345",
  },
} as const;

/**
 * Autentica um usuario pela tela de login e aguarda sair de /login.
 */
export async function fazerLogin(
  page: Page,
  email: string,
  senha: string,
): Promise<void> {
  if (!page.url().includes("/login")) {
    await page.goto("/login");
  }

  await expect(
    page.getByRole("heading", { name: "Bem-vindo de volta!" }),
  ).toBeVisible();

  await page.locator("#email").fill(email);
  await page.locator("#senha").fill(senha);

  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login")),
    page.getByRole("button", { name: "Entrar" }).click(),
  ]);
}

/**
 * Retorna uma data futura no formato YYYY-MM-DD (UTC), alinhada ao atributo min
 * do campo de data em ReservaClient.
 */
export function dataFuturaIso(offsetDias: number): string {
  const data = new Date(Date.now() + offsetDias * 86_400_000);
  return data.toISOString().split("T")[0];
}

/**
 * Converte YYYY-MM-DD para DD/MM/YYYY (padrao exibido nas tabelas e resumo).
 */
export function formatarIsoParaBr(dataIso: string): string {
  return dataIso.split("-").reverse().join("/");
}
