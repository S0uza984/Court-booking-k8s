# Court Booking — Projeto 3 de Computação em Nuvem

Aplicação web para reserva de quadras esportivas executada em containers no **Minikube**, com balanceamento de carga via **NGINX Ingress Controller** e suítes de testes **unitários**, **de integração** e **end-to-end (E2E)**.

Desenvolvido para a disciplina de Computação em Nuvem da PUC-Campinas (Escola Politécnica, 2026).

---

## Objetivos

- Executar a aplicação em containers orquestrados pelo **Minikube**
- Deployment do front-end/web com **3 pods**, balanceados por um **NGINX Ingress Controller**
- Banco de dados **MySQL 8** em **1 pod** com armazenamento persistente (PVC)
- Pelo menos **7 testes unitários**, **3 testes de integração** e **2 testes E2E**
- Pipeline de CI no GitHub Actions disparado em cada push e pull request para `main`

## Stack

Next.js 16, Node.js 22, MySQL 8, Docker, Kubernetes (Minikube), NGINX Ingress Controller, Vitest e Playwright.

---

## Estrutura do repositório

```text
Court-booking-k8s/
├── db/
│   ├── schema.sql        # tabelas: usuario, quadra, reserva
│   └── seed.sql          # carga inicial: admin, clientes e quadras
├── k8s/
│   ├── .env.example      # modelo das variáveis para o Secret app-secrets
│   ├── namespace.yaml    # namespace court-booking
│   ├── mysql/            # PVC, Service e Deployment do MySQL (1 pod)
│   └── web/              # ConfigMap, Service, Deployment (3 pods) e Ingress NGINX
└── web/                  # aplicação Next.js
    ├── app/              # páginas e rotas de API (incluindo /api/health)
    ├── components/
    ├── lib/              # pool MySQL, sessão JWT, validações e regras de reserva
    ├── proxy.ts          # proteção de rotas por sessão e papel
    ├── Dockerfile        # build multi-stage (output standalone)
    └── tests/
        ├── unit/         # 25 testes unitários (Vitest)
        ├── integration/  # 3 arquivos / 9 cenários com MySQL real (Vitest)
        └── e2e/          # 2 fluxos ponta a ponta (Playwright)
```

---

## Contas de teste

Criadas automaticamente por `db/seed.sql`:

| Papel | E-mail | Senha |
|---|---|---|
| Admin | `admin@example.com` | `admin12345` |
| Cliente | `ana.souza@example.com` | `cliente123` |
| Cliente | `bruno.lima@example.com` | `cliente123` |

*Credenciais apenas de desenvolvimento: as senhas são armazenadas com hash bcrypt e `example.com` é um domínio reservado (RFC 2606).*

---

## Pré-requisitos e instalação

Ferramentas necessárias: **Node.js 22+**, **Docker**, **Minikube** e **kubectl**.

A partir da **raiz do repositório**, instale as dependências da aplicação e o navegador Chromium do Playwright (apenas na primeira vez ou após atualizar pacotes):

```bash
cd web
npm ci
npx playwright install chromium
cd ..
```

---

## 1. Testes unitários

Validam sessão JWT, middleware de proteção de rotas (`proxy.ts`), cálculo de horário de reserva e validação de cadastro, de forma isolada (sem banco nem cluster). Documentação detalhada em [`web/tests/unit/TESTES_UNITARIOS.md`](web/tests/unit/TESTES_UNITARIOS.md).

```bash
cd web
npm run test:unit
cd ..
```

---

## 2. Testes de integração

Validam a integração entre os Route Handlers do Next.js, `bcryptjs`, JWT e o **MySQL 8 real** (incluindo unicidade `errno 1062`, coluna gerada `horario_ocupado` e chave estrangeira `errno 1451`). Documentação detalhada em [`web/tests/integration/TESTES_INTEGRACAO.md`](web/tests/integration/TESTES_INTEGRACAO.md).

1. Suba um container temporário do MySQL 8 com as credenciais padrão de `web/vitest.integration.config.ts`:

```bash
docker run -d \
  --name mysql-court-test \
  -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=court_booking \
  -p 3306:3306 \
  mysql:8.0
```

2. Aguarde o MySQL aceitar conexões:

```bash
until docker exec mysql-court-test mysqladmin ping -h 127.0.0.1 -uroot -proot --silent; do
  sleep 2
done
```

3. Execute os testes de integração (o setup cria as tabelas de `db/schema.sql` automaticamente e limpa os registros de teste ao final):

```bash
cd web
npm run test:integration
cd ..
```

*(Para rodar um único arquivo: `npm run test:integration -- tests/integration/autenticacao.test.ts`, `reservas.test.ts` ou `quadras.test.ts`.)*

4. Ao terminar, remova o container temporário:

```bash
docker rm -f mysql-court-test
```

---

## 3. Ambiente Kubernetes no Minikube

Execute todos os comandos abaixo a partir da **raiz do repositório**.

### 3.1 Iniciar Minikube e habilitar o NGINX Ingress

```bash
minikube start --driver=docker
minikube addons enable ingress
```

### 3.2 Construir a imagem Docker e carregar no Minikube

```bash
docker build -t court-booking-web:local web
minikube image load court-booking-web:local --overwrite
```

### 3.3 Criar Namespace, Secret e ConfigMap de inicialização do MySQL

Se ainda não criou o arquivo de segredos local, copie o modelo e edite as senhas (`k8s/.env` é ignorado pelo Git):

```bash
cp k8s/.env.example k8s/.env
```

Crie o namespace, o Secret `app-secrets` e o ConfigMap `mysql-init` (os prefixos `01-` e `02-` garantem que o schema seja executado antes do seed):

```bash
kubectl apply -f k8s/namespace.yaml

kubectl create secret generic app-secrets -n court-booking \
  --from-env-file=k8s/.env

kubectl create configmap mysql-init -n court-booking \
  --from-file=01-schema.sql=db/schema.sql \
  --from-file=02-seed.sql=db/seed.sql
```

### 3.4 Aplicar todos os manifestos e aguardar os pods

```bash
kubectl apply -f k8s/ -R
kubectl rollout status deployment/mysql -n court-booking
kubectl rollout status deployment/web -n court-booking
kubectl get pods -n court-booking
```

Você deve ver **1 pod `mysql`** e **3 pods `web`**, todos `1/1 Running`.

### 3.5 Acessar o site e validar balanceamento + auto-recuperação

- **No Linux (driver `docker`):** o Ingress normalmente já responde direto no IP do Minikube (`minikube ip`, em geral `http://192.168.49.2`).
- **No Windows / macOS (ou se preferir usar `http://127.0.0.1`):** mantenha `minikube tunnel` aberto em um segundo terminal.

#### Testar o balanceamento de carga entre os 3 pods

Usando o IP do Minikube (Linux):
```bash
MINIKUBE_IP=$(minikube ip)
for i in {1..6}; do curl -s "http://$MINIKUBE_IP/api/health"; echo; done
```

Ou usando `minikube tunnel` (`http://127.0.0.1`):
```bash
for i in {1..6}; do curl -s http://127.0.0.1/api/health; echo; done
```

As respostas `{"status":"ok","pod":"web-..."}` alternam entre os 3 pods.

#### Testar auto-recuperação (*self-healing*)

Apague qualquer um dos pods `web` e veja o Deployment criar um novo automaticamente:

```bash
kubectl delete pod <nome-do-pod-web> -n court-booking
kubectl get pods -n court-booking
```

### 3.6 Comandos úteis do cluster

- **Atualizar os pods após alterar o código em `web/`:**
  ```bash
  docker build -t court-booking-web:local web
  minikube image load court-booking-web:local --overwrite
  kubectl rollout restart deployment/web -n court-booking
  kubectl rollout status deployment/web -n court-booking
  ```
- **Resetar completamente o ambiente (incluindo banco de dados):**
  ```bash
  kubectl delete namespace court-booking
  ```
- **Parar o Minikube ao finalizar:**
  ```bash
  minikube stop
  ```

---

## 4. Testes End-to-End (E2E)

Simulam a navegação real no Chromium via Playwright contra a aplicação servida pelo Ingress no Minikube (fluxo completo de reserva do cliente e bloqueio de cliente em `/admin` + acesso do administrador ao dashboard). Documentação detalhada em [`web/tests/e2e/TESTES_E2E.md`](web/tests/e2e/TESTES_E2E.md).

Com o ambiente do passo 3 rodando:

- **Acessando direto pelo IP do Minikube** (padrão `http://192.168.49.2` em `web/playwright.config.ts`):
  ```bash
  cd web
  PLAYWRIGHT_BASE_URL="http://$(minikube ip)" npm run test:e2e
  cd ..
  ```
- **Ou via `minikube tunnel` (`http://127.0.0.1`):**
  ```bash
  cd web
  PLAYWRIGHT_BASE_URL=http://127.0.0.1 npm run test:e2e
  cd ..
  ```

---

## Status

- [x] Containerizar a aplicação (`web/Dockerfile`, `output: "standalone"`, `/api/health`)
- [x] Manifestos Kubernetes (3 réplicas `web`, MySQL em 1 pod com PVC, NGINX Ingress)
- [x] Testes unitários (25 testes — mínimo: 7)
- [x] Testes de integração (9 cenários — mínimo: 3)
- [x] Testes E2E (2 fluxos — mínimo: 2)
- [ ] Workflow do GitHub Actions em push e pull request para `main`
