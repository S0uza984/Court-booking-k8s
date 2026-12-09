# Documentação dos Testes End-to-End (E2E)

Este documento descreve os **2 testes E2E** criados na pasta `web/tests/e2e/` com **Playwright**, seguindo a **Fase 5** do roteiro do Projeto 3.

---

## Visão Geral e Arquitetura

Os testes E2E simulam a jornada real no navegador (Chromium) contra a aplicação servida pelo **Ingress NGINX no Minikube** (`http://192.168.49.2`), validando front-end, proteção de rotas (`proxy.ts`), cookies de sessão JWT e persistência no MySQL.

### Estrutura de arquivos

```text
web/
├── playwright.config.ts          # Configuração do Playwright (baseURL, Chromium, retries)
└── tests/
    └── e2e/
        ├── TESTES_E2E.md         # Este documento
        ├── helpers.ts            # Credenciais do seed, login e utilitários de data
        ├── usuario.spec.ts       # Teste E2E 1: fluxo completo do cliente (reserva)
        └── admin.spec.ts         # Teste E2E 2: bloqueio do cliente em /admin e dashboard do admin
```

---

## Testes Implementados

### 1. `tests/e2e/usuario.spec.ts` — Fluxo do Usuário (Cliente)

Cobre o requisito do roteiro: *"O cliente faz login, escolhe quadra e horário, e a reserva aparece na lista."*

1. Acessa `/login` e autentica com a conta de cliente semeada em `db/seed.sql` (`ana.souza@example.com` / `cliente123`).
2. Confirma o redirecionamento para `/cliente` (`Minhas reservas`) e navega para `/cliente/reservar` (`Reservar quadra`).
3. Seleciona a quadra `Quadra 1 - Saibro`, escolhe uma data futura com horário disponível e seleciona o primeiro horário livre.
4. Confirma a reserva, aceita o diálogo de confirmação e valida que o endpoint `POST /api/reservas` respondeu `201` e que o horário ficou bloqueado na grade.
5. Retorna para `/cliente` (`Minhas reservas`) e verifica que a nova reserva aparece na tabela com status `Confirmada`.

### 2. `tests/e2e/admin.spec.ts` — Fluxo do Administrador e Controle de Acesso

Cobre o requisito do roteiro: *"O cliente tenta abrir /admin e é barrado; o admin faz login e vê o dashboard."*

1. Verifica que um acesso não autenticado a `/admin` redireciona para `/login?redirect=%2Fadmin`.
2. Autentica como cliente (`ana.souza@example.com`), tenta acessar `/admin` e confirma o bloqueio (redirecionamento para `/cliente`) e resposta `403` em `GET /api/admin/estatisticas`.
3. Encerra a sessão pelo botão `Sair` e autentica como administrador (`admin@example.com` / `admin12345`).
4. Confirma o acesso a `/admin` e a exibição do dashboard (`Visão Geral do Clube`, KPIs, gráficos e `Agenda de Reservas`), além da navegação para `/admin/quadras` (`Gerenciamento de Quadras`).

---

## Pré-requisitos e Execução

### 1. Instalar dependências e navegador do Playwright

Na pasta `web/`:

```bash
cd web
npm ci
npx playwright install chromium
```

### 2. Subir o ambiente no Minikube (conforme Fase 2 do roteiro)

Com o cluster rodando, os 3 pods `web` prontos e o Ingress respondendo no IP do Minikube (`http://192.168.49.2`):

```bash
cd web
npm run test:e2e
```

### 3. Variáveis de ambiente opcionais

| Variável | Descrição | Padrão |
| :--- | :--- | :--- |
| `PLAYWRIGHT_BASE_URL` (ou `BASE_URL`) | URL base da aplicação (Ingress ou servidor local) | `http://192.168.49.2` |
| `E2E_CLIENT_EMAIL` / `E2E_CLIENT_PASSWORD` | Credenciais do cliente de teste | `ana.souza@example.com` / `cliente123` |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | Credenciais do admin de teste | `admin@example.com` / `admin12345` |

Exemplo rodando contra um servidor local na porta `3000`:

```bash
PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e
```
