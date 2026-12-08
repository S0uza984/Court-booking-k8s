# Documentação dos Testes de Integração

Este documento descreve os **3 testes de integração** (totalizando **9 cenários**) criados para o projeto na pasta `web/tests/integration/`, executados com **Vitest** conectado a um banco **MySQL** real.

---

## Visão Geral e Arquitetura

Os testes de integração validam o fluxo completo entre os **Route Handlers do Next.js**, a **camada de validação e sessão JWT** (`bcryptjs` + `jose`), o **pool de conexões** (`@/lib/db`) e as **regras relacionais do MySQL** definidas em `db/schema.sql` (`UNIQUE KEY`, `FOREIGN KEY` e coluna gerada `horario_ocupado`).

* **Banco de dados real:** As consultas SQL são executadas diretamente no MySQL (`mysql2/promise`), sem mocks de `@/lib/db`.
* **Sessão real:** Os tokens JWT são assinados e validados de verdade por `@/lib/sessao`. Apenas `cookies()` de `next/headers` é substituído por um armazenamento em memória (`helpers/setup.ts`) para permitir o ciclo de login/cookie fora do servidor HTTP do Next.js.
* **Isolamento:** Cada arquivo cria registros com sufixo único (`sufixoUnico()`) e remove os próprios dados no `afterAll`, preservando eventuais dados de `db/seed.sql`.

### Estrutura de arquivos

```text
web/
├── vitest.integration.config.ts           # Configuração do Vitest para testes de integração
└── tests/
    ├── TESTES_INTEGRACAO.md               # Este documento
    └── integration/
        ├── helpers/
        │   └── setup.ts                   # Schema MySQL, cookie jar em memória e encerramento do pool
        ├── autenticacao.test.ts           # Teste 1: Cadastro, login, JWT e logout (3 cenários)
        ├── reservas.test.ts               # Teste 2: Reservas, erro 1062 e cancelamento (3 cenários)
        └── quadras.test.ts                # Teste 3: CRUD admin de quadras e erro 1451 (3 cenários)
```

---

## Pré-requisitos para Execução

### 1. Instalar as dependências do projeto

Na pasta `web/`:

```bash
cd web
npm ci
```

*(Caso o Vitest esteja instalado apenas na raiz do repositório, garanta também `npm install` na raiz ou execute via `../node_modules/.bin/vitest`.)*

### 2. Ter uma instância do MySQL 8 disponível

Exemplo rápido subindo um container MySQL 8 local com Docker:

```bash
docker run -d \
  --name mysql-court-test \
  -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=court_booking \
  -p 3306:3306 \
  mysql:8.0
```

> **Nota:** Ao iniciar pela primeira vez, `garantirSchemaMySql()` (em `tests/integration/helpers/setup.ts`) cria o banco `DB_NAME` (se o usuário tiver permissão) e executa `db/schema.sql` automaticamente.

### 3. Variáveis de ambiente

O arquivo `web/vitest.integration.config.ts` utiliza as variáveis abaixo (com valores padrão caso não estejam exportadas no shell):

| Variável | Descrição | Padrão em `vitest.integration.config.ts` |
| :--- | :--- | :--- |
| `DB_HOST` | Endereço do MySQL | `127.0.0.1` |
| `DB_PORT` | Porta do MySQL | `3306` |
| `DB_NAME` | Nome do banco de dados | `court_booking` |
| `DB_USER` | Usuário do MySQL | `root` |
| `DB_PASSWORD` | Senha do MySQL (obrigatória e não vazia em `lib/db.ts`) | `root` |
| `JWT_SECRET` | Chave JWT com no mínimo 32 caracteres | `"a".repeat(32)` |

Se o seu MySQL usar credenciais diferentes, exporte as variáveis antes de rodar os testes:

```bash
export DB_HOST=127.0.0.1
export DB_PORT=3306
export DB_NAME=court_booking
export DB_USER=root
export DB_PASSWORD=sua_senha
```

---

## Testes Realizados

| Arquivo | Fluxo Integrado | Cenários | Regras de Banco Validadas |
| :--- | :--- | :---: | :--- |
| `tests/integration/autenticacao.test.ts` | Cadastro, Login, JWT e Logout | 3 | `UNIQUE KEY uq_usuario_email` (`ER_DUP_ENTRY` -> HTTP `409`), hash `bcrypt`, papel forçado para `'cliente'` |
| `tests/integration/reservas.test.ts` | Criação, Listagem e Cancelamento de Reservas | 3 | `UNIQUE KEY uq_reserva_horario` (`errno 1062` -> HTTP `409`) e coluna gerada `horario_ocupado` |
| `tests/integration/quadras.test.ts` | CRUD Administrativo de Quadras | 3 | `UNIQUE KEY uq_quadra_nome` (`errno 1062` -> `409`) e `FOREIGN KEY fk_reserva_quadra` (`errno 1451` -> `409`) |

---

### Teste 1: `tests/integration/autenticacao.test.ts`

Valida a integração entre `POST /api/auth/cadastro`, `POST /api/auth/login`, `POST /api/auth/logout`, `bcryptjs`, `@/lib/sessao` e a tabela `usuario`.

1. **Cadastro completo e persistência no MySQL:** Envia `POST /api/auth/cadastro` com `nome` contendo espaços extras, e-mail em maiúsculas e tentativa de enviar `papel: "admin"`. Confirma status `201`, gravação com `nome` aparado e `email` em minúsculas, `papel = "cliente"`, senha armazenada como hash bcrypt (`bcrypt.compare` verdadeiro) e cookie `sessao` válido em `lerSessao()`.
2. **Bloqueio de e-mail duplicado:** Tenta cadastrar um segundo usuário com o mesmo e-mail (variando maiúsculas/minúsculas). Confirma que o MySQL rejeita a inserção duplicada e a API retorna `409` sem criar sessão.
3. **Login e Logout:** Valida que `POST /api/auth/login` rejeita senha incorreta com `401`, autentica credenciais válidas com `200` (sem expor `senha_hash`) criando cookie JWT válido, e que `POST /api/auth/logout` encerra a sessão (`lerSessao()` retorna `null`).

---

### Teste 2: `tests/integration/reservas.test.ts`

Valida a integração entre `POST /api/reservas`, `GET /api/reservas`, `calcularHoraFim()`, `@/lib/sessao` e a tabela `reserva` no MySQL.

1. **Bloqueio sem sessão e horário inválido (`23:00`):** Garante retorno `401` para requisição não autenticada e `400` ao tentar reservar às `23:00`, sem inserir registro no MySQL.
2. **Criação e listagem de horários ocupados:** Autentica o cliente, cria reserva para `14:00` (`201`), verifica no MySQL `hora_fim = "15:00:00"`, `status = "confirmada"` e `horario_ocupado` preenchido, além de confirmar que `GET /api/reservas` retorna `["14:00:00"]`.
3. **Prevenção de duplicidade (`1062`) e liberação após cancelamento:** Um segundo usuário tenta reservar a mesma quadra, data e horário (`18:00`) e recebe `409`. Após o cancelamento (`UPDATE reserva SET status = 'cancelada'`), confirma que o MySQL zera `horario_ocupado` para `NULL`, que `GET /api/reservas` retorna `{ ocupados: [] }` e que o segundo usuário passa a conseguir reservar o horário (`201`).

---

### Teste 3: `tests/integration/quadras.test.ts`

Valida a integração entre `GET/POST /api/admin/quadras`, `PUT/DELETE /api/admin/quadras/[id]`, controle de acesso por papel e integridade referencial no MySQL.

1. **Controle de acesso e criação/listagem:** Garante que um usuário `"cliente"` recebe `403` no `POST`, enquanto `"admin"` cria uma quadra (`201`) e `GET /api/admin/quadras` retorna os campos convertidos (`coberta` e `ativa` booleanos, `valor_hora` numérico).
2. **Unicidade de nome e atualização (`PUT`):** Valida retorno `409` ao tentar cadastrar quadra com nome já existente (`uq_quadra_nome`) e verifica que `PUT /api/admin/quadras/[id]` persiste as alterações de nome, modalidade, cobertura, valor e status ativo no MySQL.
3. **Integridade referencial na exclusão (`1451`):** Vincula uma reserva à quadra e confirma que `DELETE /api/admin/quadras/[id]` retorna `409` mantendo o registro no banco; após remover a reserva vinculada, confirma que o `DELETE` retorna `200` e exclui a quadra do MySQL.

---

## Como Executar os Testes

Todos os comandos abaixo devem ser executados a partir da pasta `web/`:

```bash
cd web
```

### Executar todos os 3 testes de integração juntos

```bash
npm run test:integration
```

*(Equivalente a `npx vitest run --config vitest.integration.config.ts`.)*

---

### Executar cada teste individualmente (por arquivo)

#### 1. Apenas o teste de Autenticação (`autenticacao.test.ts`)

```bash
npm run test:integration -- tests/integration/autenticacao.test.ts
```

#### 2. Apenas o teste de Reservas (`reservas.test.ts`)

```bash
npm run test:integration -- tests/integration/reservas.test.ts
```

#### 3. Apenas o teste de Quadras (`quadras.test.ts`)

```bash
npm run test:integration -- tests/integration/quadras.test.ts
```

---

### Executar um cenário específico dentro de um arquivo (filtro `-t`)

Caso queira validar um único `it(...)` isoladamente, adicione `-- -t "<trecho do nome do teste>"`:

```bash
# Exemplo: testar apenas a prevenção de reserva duplicada e liberação após cancelamento
npm run test:integration -- tests/integration/reservas.test.ts -t "impede reserva duplicada"

# Exemplo: testar apenas o bloqueio de exclusão por chave estrangeira (errno 1451)
npm run test:integration -- tests/integration/quadras.test.ts -t "impede exclusão de quadra"

# Exemplo: testar apenas o bloqueio de e-mail duplicado no cadastro
npm run test:integration -- tests/integration/autenticacao.test.ts -t "e-mail já existente"
```
