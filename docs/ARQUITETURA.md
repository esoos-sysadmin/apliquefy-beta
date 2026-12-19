# Arquitetura do Apliquefy (estado em 15/12/2026)

Hoje existem **dois caminhos de candidatura** que compartilham a mesma web, o mesmo banco e os mesmos créditos:

| Caminho | Onde roda | Plataformas | Quem dispara |
|---|---|---|---|
| **Local (desktop)** | PC do usuário: Electron + engine Python filho | LinkedIn, InfoJobs (com login do usuário) | Usuário ativa a campanha no desktop |
| **Nuvem** | Worker Python no Railway + navegador no Browserbase | Sites de empresas (ATS: Greenhouse, Lever, Ashby; outros via agente genérico) | Worker sozinho: descoberta → matching → fila |

O celular **não tem app nativo** (`apps/mobile` está vazio): é a web responsiva + PWA + web push.

---

## Visão geral

```mermaid
flowchart LR
  U((Usuário))

  subgraph Vercel["apps/web · Next.js 16 (Vercel)"]
    UI["Painel + PWA<br/>(app/(frontend))"]
    API["API pública<br/>/api/* · sessão Clerk"]
    INT["API interna<br/>/api/internal/* · x-worker-token"]
    SVC["backend/modules<br/>Zod → Controller → Service"]
  end

  DB[("PostgreSQL<br/>Prisma · @repo/database")]

  subgraph PC["Computador do usuário"]
    DESK["apps/desktop<br/>Electron + React"]
    ENG["apps/robots · rpa_engine<br/>FastAPI 127.0.0.1"]
    CHR["Chrome real<br/>(Playwright + browser-use)"]
  end

  subgraph Railway["Railway"]
    WRK["apps/robots · rpa_engine.cloud<br/>worker (sem FastAPI)"]
  end

  BB["Browserbase<br/>navegador via CDP + live view"]:::ext
  SRC["APIs dos ATS<br/>+ Apify (LinkedIn)"]:::ext
  LI["LinkedIn / InfoJobs"]:::ext
  ATS["Formulário do ATS"]:::ext
  EXT["Clerk · Stripe · Resend<br/>OpenAI · Sentry"]:::ext

  U --> UI
  U --> DESK
  UI --> API
  API --> SVC
  INT --> SVC
  SVC --> DB
  SVC --- EXT

  DESK -- "REST + token Clerk" --> API
  DESK -- "spawn · HTTP + WS<br/>Bearer efêmero" --> ENG
  ENG -- "WebApiClient<br/>runtime, limite, candidaturas, débito" --> API
  ENG --> CHR --> LI

  SRC --> WRK
  WRK -- "upsert vagas · enqueue · claim<br/>PATCH · débito" --> INT
  WRK --> BB --> ATS
  API -. "web push / e-mail<br/>needs_user" .-> U
  U -. "live view (resolve captcha)" .-> BB

  classDef ext fill:#eee,stroke:#999,color:#333
```

---

## Peças

### `apps/web` — Next.js (Vercel)
- **Painel**: `dashboard`, `curriculos`, `campanhas`, `candidaturas` (inclui `/candidaturas/[id]/concluir` do handoff), `relatorios`, `assinatura`, `conta`, `desktop`. PWA via `app/manifest.ts` + `public/sw.js`.
- **API pública** (Clerk): currículos (CRUD, PDF com jsPDF, import, análise, tradução), campanhas (`linkedin`, `infojobs`, `ats`, activate/pause/runtime/daily-status), `job-applications`, `credits/*`, `stripe/*`, `push/subscribe`, `desktop-auth/session`, `ai/*` (proxy OpenAI e TTS), `ab-tests`, webhooks `clerk` e `stripe`.
- **API interna** (`/api/internal/*`, header `x-worker-token`): só o worker da nuvem usa. `postings/upsert|candidates|[id]`, `boards`, `campaigns/active`, `applications/enqueue|claim|[id]|sweep`, `resumes/[id]` e `/pdf`, `credits/debit-flat`. Chama os **mesmos services** da API pública.
- **Módulos** (`backend/modules`): `resume`, `campaign`, `job`, `job-posting`, `job-application`, `credits`, `stripe`, `notification`, `report`, `ab-test`.
- Integrações: Clerk (auth), Stripe (planos/créditos), Resend (e-mail), web-push, Sentry, Featurebase.

### `apps/desktop` — Electron (caminho local)
- Autentica via Clerk num `BrowserWindow` e fala com a web por REST.
- `session-service` captura login do LinkedIn/InfoJobs num Chrome real e guarda o `storage-state.json`; `session-heartbeat` pausa campanhas com sessão vencida.
- `rpa-process-service` sobe o engine Python (venv em dev, PyInstaller em prod), lê `RPA_ENGINE_PORT=` do stdout e checa `/health`.
- `campaign-run-service` chama `POST /runs`; `rpa-events-service` assina o WebSocket de eventos.
- Outros: `assistant-service`, `credit-service`, `notification-service`, `resume-pdf-service`.

### `apps/robots` — um pacote Python, **dois processos**

| | `python -m rpa_engine` (local) | `python -m rpa_engine.cloud` (nuvem) |
|---|---|---|
| Entrada | FastAPI em `127.0.0.1`, porta aleatória | Loop asyncio, sem servidor HTTP |
| Quem chama | Desktop | Ninguém: puxa trabalho da fila |
| Navegador | Chrome local do usuário | Browserbase (1 sessão por candidatura) |
| Peças | `api/runs.py`, `runtime/orchestrator.py`, `engines/{linkedin,infojobs}`, `runtime/apply_agent.py` (browser-use) | `discovery/`, `matching.py`, `apply.py`, `adapters/` (Greenhouse dedicado; Lever/Ashby como `FormAdapter`), `agent.py` (fallback genérico) |
| Fala com a web via | `web_api/client.py` (token do usuário) | `internal_client.py` (token de serviço) |

Compartilhados: `runtime/fit_gate.py`, `runtime/state_machine.py`, `util/resume.py`, `observability.py` (Sentry).

### `packages/`
- `database` — schema Prisma + cliente. Novidades da nuvem: `job_postings` (catálogo global de vagas), `ats_boards`, `campaign_ats`, `push_subscriptions`, `Platform.ats`, `AppStatus.needs_user`.
- `observability` — taxonomia de eventos e scrubbing de dados sensíveis para o Sentry (web e desktop).
- `ui`, `eslint-config`, `typescript-config`.

---

## Fluxo local (desktop)

```mermaid
sequenceDiagram
  participant D as Desktop
  participant E as Engine local
  participant W as Web API
  participant P as LinkedIn/InfoJobs
  D->>E: POST /runs {campaignId, storageState, PDF}
  E->>W: GET campanha runtime + daily-status
  loop cada vaga
    E->>P: busca e aplica (Chrome real + agente)
    E->>W: POST /job-applications
    E->>W: PATCH status · POST credits/debit-flat
    E-->>D: evento (WebSocket)
  end
```

## Fluxo nuvem (worker)

O worker roda quatro tarefas no mesmo processo:

| Tarefa | Frequência | O que faz |
|---|---|---|
| Descoberta | na subida + a cada `DISCOVERY_INTERVAL_HOURS` (24 h) | Lê APIs dos ATS e Apify, normaliza e faz upsert em `job_postings` |
| Matching | 1 h | Para cada campanha `ats` ativa: termos, local, remoto, limite diário, fit gate → `enqueue` |
| Envio | contínuo | `claim` exclusivo (`FOR UPDATE SKIP LOCKED`) de até `WORKER_CONCURRENCY` itens → aplica |
| Varredor | 5 min | Fecha handoffs vencidos e tentativas esgotadas |

```mermaid
sequenceDiagram
  participant Wk as Worker
  participant API as /api/internal
  participant BB as Browserbase
  participant U as Usuário (celular)
  Wk->>API: POST applications/claim
  API-->>Wk: candidatura + vaga + campanha
  Wk->>API: GET resumes/{id} (+ pdf)
  Wk->>BB: abre sessão, preenche e envia
  alt sucesso direto
    Wk->>API: PATCH applied + débito (channel=cloud)
  else captcha / verificação
    Wk->>API: PATCH needs_user + liveViewUrl
    API-->>U: web push "Conclua sua candidatura"
    U->>BB: resolve no live view
    Wk->>API: PATCH applied + débito
  else prazo vence
    Wk->>API: PATCH failed (sem cobrar)
  end
  Wk->>BB: encerra sessão
```

---

## Créditos
Os dois caminhos debitam pelo mesmo `debit-flat` idempotente (chave presa à candidatura). O custo é decidido no servidor **por canal** (local × nuvem). Falha não cobra.

## Onde aprofundar
- `docs/SDD-candidatura-nuvem.md` — ADRs e fases da nuvem
- `docs/SDD-observabilidade.md` — Sentry e taxonomia
- `docs/arquitetura/*.png` — diagramas antigos (só o caminho local)
