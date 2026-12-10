import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock do módulo de sessão para isolar os testes do proxy
vi.mock("@/lib/sessao", () => ({
  COOKIE_SESSAO: "sessao_token",
  verificarToken: vi.fn(),
}));

import { proxy, config } from "@/proxy"; // Ajuste o caminho se necessário
import { COOKIE_SESSAO, verificarToken } from "@/lib/sessao";

const mockVerificarToken = vi.mocked(verificarToken);

/**
 * Helper para criar uma NextRequest simulada com URL e cookie opcionais.
 */
function criarRequisicao(caminho: string, token?: string): NextRequest {
  const req = new NextRequest(new URL(caminho, "http://localhost:3000"));
  if (token) {
    req.cookies.set(COOKIE_SESSAO, token);
  }
  return req;
}

describe("proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Sem sessão (não autenticado)", () => {
    it("redireciona para /login com parâmetro redirect e apaga o cookie em rotas de página", async () => {
      mockVerificarToken.mockResolvedValue(null);
      const req = criarRequisicao("/cliente/perfil", "token-expirado");

      const res = await proxy(req);

      expect(res.status).toBe(307);
      const location = new URL(res.headers.get("location")!);
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("redirect")).toBe("/cliente/perfil");

      // Verifica se o cookie inválido foi removido na resposta
      const cookieRemovido = res.cookies.get(COOKIE_SESSAO);
      expect(cookieRemovido?.value).toBe("");
      expect(cookieRemovido?.expires).toBeDefined();
      expect(new Date(cookieRemovido!.expires!).getTime()).toBe(0);
    });

    it("não chama verificarToken se não houver cookie na requisição", async () => {
      const req = criarRequisicao("/admin");

      const res = await proxy(req);

      expect(mockVerificarToken).not.toHaveBeenCalled();
      expect(res.status).toBe(307);
    });

    it("retorna status 401 com JSON em rotas de API sem sessão", async () => {
      mockVerificarToken.mockResolvedValue(null);
      const req = criarRequisicao("/api/reservas");

      const res = await proxy(req);

      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ erro: "Nao autenticado." });
    });
  });

  describe("Autenticado, mas sem permissão (cliente em rota de admin)", () => {
    beforeEach(() => {
      mockVerificarToken.mockResolvedValue({ id: 1, papel: "cliente" });
    });

    it("redireciona cliente para /cliente ao acessar página /admin", async () => {
      const req = criarRequisicao("/admin/usuarios", "token-cliente");

      const res = await proxy(req);

      expect(res.status).toBe(307);
      const location = new URL(res.headers.get("location")!);
      expect(location.pathname).toBe("/cliente");
    });

    it("retorna status 403 com JSON ao acessar /api/admin", async () => {
      const req = criarRequisicao("/api/admin/relatorios", "token-cliente");

      const res = await proxy(req);

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ erro: "Sem permissao." });
    });
  });

  describe("Sessão válida e autorizada", () => {
    it("permite que cliente acesse rota de cliente", async () => {
      mockVerificarToken.mockResolvedValue({ id: 1, papel: "cliente" });
      const req = criarRequisicao("/cliente/reservas", "token-cliente");

      const res = await proxy(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
    });

    it("permite que cliente acesse rota de API comum", async () => {
      mockVerificarToken.mockResolvedValue({ id: 1, papel: "cliente" });
      const req = criarRequisicao("/api/reservas", "token-cliente");

      const res = await proxy(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
    });

    it("permite que admin acesse página /admin", async () => {
      mockVerificarToken.mockResolvedValue({ id: 99, papel: "admin" });
      const req = criarRequisicao("/admin/dashboard", "token-admin");

      const res = await proxy(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
    });

    it("permite que admin acesse /api/admin", async () => {
      mockVerificarToken.mockResolvedValue({ id: 99, papel: "admin" });
      const req = criarRequisicao("/api/admin/config", "token-admin");

      const res = await proxy(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
    });
  });

  describe("config.matcher", () => {
    it("protege apenas as rotas definidas", () => {
      expect(config.matcher).toEqual([
        "/admin/:path*",
        "/cliente/:path*",
        "/api/admin/:path*",
        "/api/reservas/:path*",
      ]);
    });
  });
});