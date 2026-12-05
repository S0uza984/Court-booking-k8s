# Court Booking — Cloud Computing Project 3

Sports court booking web application, deployed on **Minikube** with a
**CI pipeline on GitHub Actions**.

Built for the Cloud Computing course at PUC-Campinas (Escola Politécnica, 2026).

## Goals

- Run the application in containers orchestrated by Minikube
- Front-end deployment with **3 pods**, load balanced by an **NGINX Ingress Controller**
- Database in a single pod
- At least **7 unit tests**, **3 integration tests** and **2 E2E tests**
- GitHub Actions workflow running all tests on every push and pull request to `main`

## Tech stack

Next.js 16, Node.js 22, MySQL 8, Docker, Kubernetes (Minikube),
NGINX Ingress Controller and GitHub Actions.

## Repository structure

```text
Court-booking-k8s/
├── .github/
│   └── workflows/        # CI pipeline (GitHub Actions)
├── db/
│   ├── schema.sql        # tables: usuario, quadra, reserva
│   └── seed.sql          # initial data: admin, clients, courts
├── k8s/
│   ├── web/              # Kubernetes manifests for the Next.js app
│   └── mysql/            # Kubernetes manifests for the database
└── web/                  # Next.js application
    ├── app/              # pages and API routes
    ├── components/
    ├── lib/              # database pool, session (JWT), shared types
    ├── proxy.ts          # route protection by session and role
    └── tests/
        ├── unit/
        ├── integration/
        └── e2e/
```

## Test accounts

Created by `db/seed.sql`:

| Role | E-mail | Password |
|---|---|---|
| Admin | `admin@example.com` | `admin12345` |
| Client | `ana.souza@example.com` | `cliente123` |
| Client | `bruno.lima@example.com` | `cliente123` |

These are development credentials only: passwords are stored as bcrypt hashes,
and `example.com` is a reserved domain (RFC 2606).

## Status

- [ ] Containerize the application
- [ ] Kubernetes manifests (3 web replicas, MySQL, NGINX Ingress)
- [ ] Unit tests (min. 7)
- [ ] Integration tests (min. 3)
- [ ] E2E tests (min. 2)
- [ ] GitHub Actions workflow on push and pull request to `main`
