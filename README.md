# Court Booking — Cloud Computing Project 3

[![CI](https://github.com/S0uza984/Court-booking-k8s/actions/workflows/ci.yml/badge.svg)](https://github.com/S0uza984/Court-booking-k8s/actions/workflows/ci.yml)

Sports court booking web application running in containers on **Minikube**, with load balancing via **NGINX Ingress Controller**, automated **unit**, **integration**, and **end-to-end (E2E)** test suites, and a **GitHub Actions** CI pipeline.

Developed for the Cloud Computing course at PUC-Campinas (Escola Politécnica, 2026).

---

## Objectives

- Run the application in containers orchestrated by **Minikube**
- Web/front-end Deployment with **3 pods**, load-balanced by an **NGINX Ingress Controller**
- **MySQL 8** database running in **1 pod** with persistent storage (PVC)
- At least **7 unit tests**, **3 integration tests**, and **2 E2E tests**
- **GitHub Actions** CI pipeline triggered on every push and pull request to `main`

## Tech Stack

Next.js 16, Node.js 22, MySQL 8, Docker, Kubernetes (Minikube), NGINX Ingress Controller, ESLint, Vitest, Playwright, and GitHub Actions.

---

## Repository Structure

```text
Court-booking-k8s/
├── .github/
│   └── workflows/
│       └── ci.yml        # CI pipeline: lint, unit, integration (MySQL) & E2E (Minikube)
├── db/
│   ├── schema.sql        # tables: usuario, quadra, reserva
│   └── seed.sql          # initial data: admin, clients, and courts
├── k8s/
│   ├── .env.example      # template environment variables for Secret app-secrets
│   ├── namespace.yaml    # court-booking namespace
│   ├── mysql/            # MySQL PVC, Service, and Deployment (1 pod)
│   └── web/              # ConfigMap, Service, Deployment (3 pods), and NGINX Ingress
└── web/                  # Next.js application
    ├── app/              # pages and API routes (including /api/health)
    ├── components/
    ├── lib/              # MySQL pool, JWT session, validations, and booking rules
    ├── proxy.ts          # route protection by session and user role
    ├── Dockerfile        # multi-stage build (standalone output)
    └── tests/
        ├── unit/         # 25 unit tests across 4 files (Vitest)
        ├── integration/  # 9 scenarios across 3 files with real MySQL (Vitest)
        └── e2e/          # 2 end-to-end flows (Playwright)
```

---

## Test Accounts

Automatically seeded by `db/seed.sql`:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `admin12345` |
| Client | `ana.souza@example.com` | `cliente123` |
| Client | `bruno.lima@example.com` | `cliente123` |

*Development-only credentials: passwords are stored as bcrypt hashes and `example.com` is a reserved domain (RFC 2606).*

---

## Prerequisites and Setup

Required tools: **Node.js 22+**, **Docker**, **Minikube**, and **kubectl**.

From the **repository root**, install the application dependencies and Playwright's Chromium browser (only needed the first time or after updating packages):

```bash
cd web
npm ci
npx playwright install chromium
cd ..
```

---

## 1. Lint & Unit Tests

Unit tests validate JWT session handling, route-protection middleware (`proxy.ts`), booking end-time calculation, and registration validation in isolation (no database or cluster required). Detailed documentation is available in [`web/tests/unit/TESTES_UNITARIOS.md`](web/tests/unit/TESTES_UNITARIOS.md).

```bash
cd web
npm run lint
npm run test:unit
cd ..
```

---

## 2. Integration Tests

Integration tests validate the interaction between Next.js Route Handlers, `bcryptjs`, JWT, and a **real MySQL 8** instance (including uniqueness constraints `errno 1062`, the generated column `horario_ocupado`, and foreign key protection `errno 1451`). Detailed documentation is available in [`web/tests/integration/TESTES_INTEGRACAO.md`](web/tests/integration/TESTES_INTEGRACAO.md).

1. Start a temporary MySQL 8 container using the default credentials from `web/vitest.integration.config.ts`:

```bash
docker run -d \
  --name mysql-court-test \
  -e MYSQL_ROOT_PASSWORD=root \
  -e MYSQL_DATABASE=court_booking \
  -p 3306:3306 \
  mysql:8.0
```

2. Wait for MySQL to accept connections:

```bash
until docker exec mysql-court-test mysqladmin ping -h 127.0.0.1 -uroot -proot --silent; do
  sleep 2
done
```

3. Run the integration tests (the test setup automatically applies `db/schema.sql` and cleans up test records afterward):

```bash
cd web
npm run test:integration
cd ..
```

*(To run a single test file: `npm run test:integration -- tests/integration/autenticacao.test.ts`, `reservas.test.ts`, or `quadras.test.ts`.)*

4. Remove the temporary container when done:

```bash
docker rm -f mysql-court-test
```

---

## 3. Kubernetes Environment on Minikube

Run all commands below from the **repository root**.

### 3.1 Start Minikube and enable NGINX Ingress

```bash
minikube start --driver=docker
minikube addons enable ingress
```

### 3.2 Build the Docker image and load it into Minikube

```bash
docker build -t court-booking-web:local web
minikube image load court-booking-web:local --overwrite
```

### 3.3 Create Namespace, Secret, and MySQL initialization ConfigMap

If you have not created your local secrets file yet, copy the template and update the passwords (`k8s/.env` is ignored by Git):

```bash
cp k8s/.env.example k8s/.env
```

Create the namespace, the `app-secrets` Secret, and the `mysql-init` ConfigMap (the `01-` and `02-` prefixes ensure the schema runs before the seed):

```bash
kubectl apply -f k8s/namespace.yaml

kubectl create secret generic app-secrets -n court-booking \
  --from-env-file=k8s/.env

kubectl create configmap mysql-init -n court-booking \
  --from-file=01-schema.sql=db/schema.sql \
  --from-file=02-seed.sql=db/seed.sql
```

### 3.4 Apply all manifests and wait for the pods

```bash
kubectl apply -f k8s/ -R
kubectl rollout status deployment/mysql -n court-booking
kubectl rollout status deployment/web -n court-booking
kubectl get pods -n court-booking
```

You should see **1 `mysql` pod** and **3 `web` pods**, all in `1/1 Running` status.

### 3.5 Access the app and verify load balancing + self-healing

- **On Linux (`docker` driver):** the Ingress is typically reachable directly at the Minikube IP (`minikube ip`, usually `http://192.168.49.2`).
- **On Windows / macOS (or if you prefer `http://127.0.0.1`):** keep `minikube tunnel` running in a second terminal.

#### Test load balancing across the 3 pods

Using the Minikube IP (Linux):
```bash
MINIKUBE_IP=$(minikube ip)
for i in {1..6}; do curl -s "http://$MINIKUBE_IP/api/health"; echo; done
```

Or using `minikube tunnel` (`http://127.0.0.1`):
```bash
for i in {1..6}; do curl -s http://127.0.0.1/api/health; echo; done
```

The responses `{"status":"ok","pod":"web-..."}` alternate across the 3 pods.

#### Test self-healing

Delete any of the `web` pods and watch the Deployment automatically spin up a replacement:

```bash
kubectl delete pod <web-pod-name> -n court-booking
kubectl get pods -n court-booking
```

### 3.6 Useful cluster commands

- **Update pods after changing code in `web/`:**
  ```bash
  docker build -t court-booking-web:local web
  minikube image load court-booking-web:local --overwrite
  kubectl rollout restart deployment/web -n court-booking
  kubectl rollout status deployment/web -n court-booking
  ```
- **Completely reset the environment (including the database):**
  ```bash
  kubectl delete namespace court-booking
  ```
- **Stop Minikube when finished:**
  ```bash
  minikube stop
  ```

---

## 4. End-to-End (E2E) Tests

E2E tests simulate real user navigation in Chromium via Playwright against the application served through the NGINX Ingress on Minikube (full client booking flow, plus blocking a client from `/admin` and verifying administrator dashboard access). Detailed documentation is available in [`web/tests/e2e/TESTES_E2E.md`](web/tests/e2e/TESTES_E2E.md).

With the Minikube environment from step 3 running:

- **Directly via the Minikube IP** (defaults to `http://192.168.49.2` in `web/playwright.config.ts`):
  ```bash
  cd web
  PLAYWRIGHT_BASE_URL="http://$(minikube ip)" npm run test:e2e
  cd ..
  ```
- **Or via `minikube tunnel` (`http://127.0.0.1`):**
  ```bash
  cd web
  PLAYWRIGHT_BASE_URL=http://127.0.0.1 npm run test:e2e
  cd ..
  ```

---

## 5. CI Pipeline (GitHub Actions)

The CI workflow is defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and runs automatically on every **push** and **pull request** targeting `main`.

It runs three parallel jobs on `ubuntu-latest` with Node.js 22:

| Job | Description |
|---|---|
| **`unit`** (*Lint & Unit Tests*) | Installs dependencies (`npm ci`), runs ESLint (`npm run lint`), and executes the 25 Vitest unit tests (`npm run test:unit`). |
| **`integration`** (*Integration Tests — MySQL*) | Provisions a `mysql:8.0` service container with health checks and runs the 9 Vitest integration scenarios (`npm run test:integration`) against the real database. |
| **`e2e`** (*E2E Tests — Minikube + Ingress*) | Starts a Minikube cluster (`docker` driver), enables the NGINX Ingress addon, builds and loads `court-booking-web:local`, applies all Kubernetes manifests (Namespace, Secret, `mysql-init` ConfigMap, MySQL, 3 Web pods, and Ingress), waits for `/api/health` and `/login` to respond, and runs the Playwright E2E suite (`npm run test:e2e`). |

If the `e2e` job fails, the workflow automatically prints Kubernetes cluster diagnostics (pods, services, ingress, and container logs) and uploads the HTML `playwright-report` artifact (retained for 7 days) for debugging.

---

## Status

- [x] Containerize the application (`web/Dockerfile`, `output: "standalone"`, `/api/health`)
- [x] Kubernetes manifests (3 `web` replicas, MySQL in 1 pod with PVC, NGINX Ingress)
- [x] Unit tests (25 tests — minimum: 7)
- [x] Integration tests (9 scenarios — minimum: 3)
- [x] E2E tests (2 flows — minimum: 2)
- [x] GitHub Actions CI workflow on push and pull request to `main`
