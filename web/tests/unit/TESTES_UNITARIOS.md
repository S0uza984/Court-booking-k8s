# Documentação dos Testes Unitários

Este documento descreve a arquitetura, a organização e os cenários cobertos pela suíte de **25 testes unitários** do projeto, executada com **Vitest**.

---

## Visão Geral e Execução

Os testes unitários validam regras de negócio puras, autenticação, controle de acesso e sanitização de entradas de forma isolada, sem depender de banco de dados (MySQL) ou servidor HTTP ativo.

### Comando de execução

```bash
npm run test:unit
```

### Estrutura de diretórios

```text
web/
├── src/
│   ├── proxy.ts               # Middleware de autenticação e autorização
│   └── lib/
│       ├── sessao.ts          # Assinatura e verificação de tokens JWT
│       ├── reserva.ts         # Cálculo e validação de horários de reserva
│       └── validacao.ts       # Regras de validação de dados de cadastro
└── tests/
    └── unit/
        ├── sessao.test.ts     # 2 testes
        ├── proxy.test.ts      # 10 testes
        ├── reserva.test.ts    # 4 testes
        └── validacao.test.ts  # 9 testes
```

---

## Resumo da Cobertura

| Arquivo de Teste | Módulo Testado | Qtd. de Testes | Responsabilidade Principal |
| :--- | :--- | :---: | :--- |
| `tests/unit/sessao.test.ts` | `src/lib/sessao.ts` | 2 | Integridade e assinatura de tokens de sessão |
| `tests/unit/proxy.test.ts` | `src/proxy.ts` | 10 | Proteção de rotas, redirecionamentos e papéis (`admin` vs. `cliente`) |
| `tests/unit/reserva.test.ts` | `src/lib/reserva.ts` | 4 | Cálculo da hora de término e bloqueio de horários inválidos |
| `tests/unit/validacao.test.ts` | `src/lib/validacao.ts` | 9 | Validação de campos obrigatórios e opcional no cadastro de usuários |
| **Total** | **4 módulos** | **25** | — |

---

## Detalhamento por Arquivo

### 1. `tests/unit/sessao.test.ts` (2 testes)

Valida a geração (`assinarToken`) e a leitura (`verificarToken`) dos tokens de sessão utilizados para identificar usuários autenticados.

* **Isolamento:** Realiza mock de `next/headers` (`cookies`) para permitir a execução fora do ciclo de requisição do Next.js.
* **Cenários testados:**
  1. **Aceita token válido:** Gera um token para `{ id: 1, papel: "cliente" }` e confirma que a verificação decodifica exatamente o mesmo payload.
  2. **Rejeita token adulterado:** Altera os caracteres finais da assinatura de um token válido e garante que `verificarToken` retorna `null`.

---

### 2. `tests/unit/proxy.test.ts` (10 testes)

Valida o comportamento do middleware de proteção de rotas (`proxy.ts`), garantindo que requisições não autenticadas ou sem permissão sejam bloqueadas antes de atingirem páginas ou endpoints de API.

* **Isolamento:** Realiza mock de `@/lib/sessao` (`verificarToken` e `COOKIE_SESSAO`) e constrói instâncias simuladas de `NextRequest`.
* **Cenários testados:**
  * **Sem sessão (não autenticado):**
    1. Redireciona rotas de página (ex.: `/cliente/perfil`) para `/login?redirect=/cliente/perfil` (status `307`) e remove o cookie de sessão inválido (`Expires=Thu, 01 Jan 1970 00:00:00 GMT`).
    2. Evita chamadas desnecessárias a `verificarToken` quando não há cookie na requisição.
    3. Retorna status HTTP `401` com `{ erro: "Nao autenticado." }` em rotas de API (`/api/*`).
  * **Autenticado, mas sem permissão (`cliente` em rota de `admin`):**
    4. Redireciona um usuário com papel `cliente` para `/cliente` (status `307`) ao tentar acessar `/admin/*`.
    5. Retorna status HTTP `403` com `{ erro: "Sem permissao." }` quando um `cliente` tenta acessar `/api/admin/*`.
  * **Sessão válida e autorizada:**
    6. Permite que `cliente` acesse rotas de página em `/cliente/*` (`x-middleware-next: 1`).
    7. Permite que `cliente` acesse rotas comuns de API em `/api/reservas/*`.
    8. Permite que `admin` acesse páginas administrativas em `/admin/*`.
    9. Permite que `admin` acesse endpoints administrativos em `/api/admin/*`.
  * **Configuração de rotas:**
    10. Confirma que `config.matcher` protege exclusivamente `/admin/:path*`, `/cliente/:path*`, `/api/admin/:path*` e `/api/reservas/:path*`, mantendo rotas públicas (como `/login` e cadastro) acessíveis.

---

### 3. `tests/unit/reserva.test.ts` (4 testes)

Valida a função pura `calcularHoraFim(horaInicio)` extraída para `src/lib/reserva.ts`, responsável por calcular a duração padrão de 1 hora das reservas de quadra.

* **Cenários testados:**
  1. **Formatação com zero à esquerda:** Converte `"08:00"` em `"09:00:00"` e `"09:00:00"` em `"10:00:00"`.
  2. **Horários vespertinos e noturnos:** Converte `"14:00"` em `"15:00:00"` e `"22:00"` em `"23:00:00"`.
  3. **Bloqueio de transição de dia (`23:00`):** Retorna `null` para `"23:00"` e `"23:00:00"`, evitando a geração do horário inválido `"24:00:00"` no banco de dados.
  4. **Rejeição de entradas malformadas ou fora de faixa:** Retorna `null` para strings vazias (`""`), textos não numéricos (`"abc"`), valores negativos (`"-01:00"`) e horas inexistentes (`"25:00"`).

---

### 4. `tests/unit/validacao.test.ts` (9 testes)

Valida a função pura `validarCadastro(corpo)` extraída para `src/lib/validacao.ts`, utilizada no endpoint `POST /api/cadastro` para barrar requisições inválidas antes de executar o hash de senha (`bcrypt`) ou consultas no MySQL.

* **Cenários testados:**
  * **Casos de sucesso:**
    1. Aceita payload completo com `nome`, `email`, `telefone` e `senha` válidos, retornando `null`.
    2. Aceita payload sem o campo opcional `telefone`.
  * **Validação de nome:**
    3. Rejeita `nome` ausente ou de tipo diferente de `string` (`"Informe o nome completo."`).
    4. Rejeita `nome` com menos de 3 caracteres ou composto apenas por espaços em branco.
  * **Validação de e-mail:**
    5. Rejeita `email` ausente, sem `@`, sem domínio ou contendo espaços (`"E-mail invalido."`).
  * **Validação de senha:**
    6. Rejeita `senha` ausente ou com menos de 8 caracteres (`"A senha precisa ter ao menos 8 caracteres."`).
    7. Aceita `senha` no limite exato de 8 caracteres.
  * **Validação de telefone e integridade do payload:**
    8. Rejeita `telefone` quando enviado com tipo inválido, como número ou `null` (`"Telefone invalido."`).
    9. Trata corpos nulos ou indefinidos (`null` / `undefined`) sem lançar exceções de leitura de propriedade.

---

## Diretrizes para Novos Testes

1. **Extração de regras puras:** Sempre que uma rota de API (`route.ts`) contiver cálculos, formatações ou validações de entrada, extraia essa lógica para uma função pura em `src/lib/` antes de escrever o teste.
2. **Nomenclatura:** Crie arquivos de teste em `tests/unit/<nome-do-modulo>.test.ts` espelhando o nome do arquivo em `src/lib/`.
3. **Independência:** Testes unitários não devem realizar conexões reais de rede ou banco de dados; utilize `vi.mock()` apenas quando o módulo importar APIs específicas do runtime do Next.js (como `next/headers`).