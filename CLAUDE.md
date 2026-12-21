# Apliquefy — Contexto do Projeto para Claude

## O que é o Apliquefy

Apliquefy é uma plataforma de automação de candidaturas a vagas de emprego. O usuário configura parâmetros (currículo, filtros de busca, limites diários) na **web**, e as candidaturas saem por **dois caminhos** que compartilham web, banco e créditos:

- **Local (desktop)**: um **agente desktop** executa as candidaturas no LinkedIn e no InfoJobs, com o login do próprio usuário, enquanto o computador está ligado. A automação roda num **engine RPA em Python** (Playwright + agente de IA) que o app desktop inicia como processo filho.
- **Nuvem**: um **worker Python** (Railway) descobre vagas em sites de empresas (ATS: Greenhouse, Lever, Ashby; demais via agente genérico), cruza com as campanhas e envia pelo **Browserbase**, sem o PC do usuário. Captcha/verificação vira `needs_user`: o usuário recebe web push e resolve pelo live view. É isso que permite usar o Apliquefy no celular.

Comunicação:

- **web ↔ desktop**: API REST + sessão Clerk (o desktop autentica num `BrowserWindow`).
- **desktop ↔ robots (local)**: HTTP local em `127.0.0.1` (Bearer token efêmero, porta negociada via stdout) + WebSocket para eventos de execução ao vivo.
- **robots local → web**: `WebApiClient` chama a API Next.js com o token do usuário (runtime/limite diário, candidaturas, débito).
- **worker da nuvem → web**: `InternalClient` chama `/api/internal/*` com o token de serviço (`x-worker-token`).

Diagramas e fluxos completos: `docs/ARQUITETURA.md`. Decisões da nuvem: `docs/SDD-candidatura-nuvem.md`.

---

## Estrutura do monorepo (Turborepo + npm workspaces)

```
apliquefy/
├── apps/
│   ├── web/          # Next.js 16 — painel web + PWA + API Routes (backend)
│   ├── desktop/      # Electron + React + Vite — shell/orquestrador local
│   ├── robots/       # Python (uv) — engine RPA local (FastAPI) + worker da nuvem
│   └── mobile/       # vazio: o celular é a web responsiva + PWA
├── packages/
│   ├── database/       # Prisma schema + cliente PostgreSQL (@repo/database)
│   ├── observability/  # Taxonomia de eventos + scrubbing para Sentry (@repo/observability)
│   ├── ui/             # Componentes compartilhados (@repo/ui)
│   ├── eslint-config/
│   └── typescript-config/
├── docs/             # ARQUITETURA.md, SDDs, checklist de go-live
├── scripts/          # handoff.sh, regression.sh
└── .husky/           # pre-commit, pre-push, commit-msg, post-commit (Husky)
```

**Comandos raiz (Turbo):**
```bash
npm run dev              # inicia web + desktop em paralelo
npm run build            # build completo
npm run check-types
npm run test:unit        # web *.test.ts + pytest do robots
npm run test:regression  # unitários + fila da nuvem num Postgres descartável (Docker)
npm run handoff          # scripts/handoff.sh
```

O desktop empacota o engine Python local via PyInstaller (`npm run build:robots` em `apps/desktop`) e o embute em `extraResources` do build Electron. O worker da nuvem roda do código-fonte com uv: `python -m rpa_engine.cloud`.

---

## apps/web — Next.js (App Router)

### Função
Painel SaaS onde o usuário gerencia currículos, cria campanhas, acompanha candidaturas, assina planos e vê relatórios. Expõe a API REST consumida pelo painel, pelo desktop/engine local e (via rotas internas) pelo worker da nuvem.

### Rotas de página (`app/(frontend)/`)
| Rota | Descrição |
|---|---|
| `/dashboard` | Visão geral, métricas |
| `/curriculos` | Listagem e criação de currículos |
| `/campanhas` | Listagem de campanhas |
| `/campanhas/nova` | Criar campanha LinkedIn, InfoJobs ou Sites de empresas (ATS) |
| `/candidaturas/[id]/concluir` | Handoff: usuário resolve captcha/verificação pelo live view |
| `/relatorios` | Relatórios de execução |
| `/assinatura` | Planos e gerenciamento de créditos |
| `/conta` | Dados da conta |
| `/desktop` | Instruções e download do app desktop |

PWA: `app/manifest.ts` + `public/sw.js` (web push com fallback por e-mail).

### API Routes (`app/api/`)
```
resumes/                    CRUD de currículos; [id]/pdf, analyze, translate; import
campaigns/linkedin/         Criar campanha LinkedIn
campaigns/infojobs/         Criar campanha InfoJobs
campaigns/ats/              Criar campanha Sites de empresas (nuvem)
campaigns/[id]/             Update, activate, pause
campaigns/[id]/runtime/     Estado de execução da campanha (lido pelo engine local)
campaigns/[id]/daily-status/ Contagem do limite diário (lido pelo engine local)
job-applications/           Registrar candidatura (POST) — engine local
job-applications/[id]/      Atualizar status/erro da candidatura (PATCH)
credits/balance|history/    Saldo e histórico
credits/debit-flat/         Débito idempotente por candidatura (engine local)
stripe/, stripe/checkout/, checkout/onboarding/   Stripe
webhooks/stripe|clerk/      Webhooks (idempotentes via WebhookEvent)
push/subscribe/             Assinatura de web push (só serviços de push conhecidos — SSRF)
desktop-auth/session/       Troca de token para o app desktop
ai/openai/[...path], ai/tts Proxy OpenAI e TTS
jobs/, reports/, ab-tests/  Vagas, relatórios, testes A/B
internal/*                  Só o worker da nuvem (header x-worker-token, ver abaixo)
```

### Rotas internas (`app/api/internal/`, `requireWorker`)
```
postings/upsert|candidates|[id]   Catálogo global de vagas (job_postings)
boards/                           Boards de ATS ativos (ats_boards)
campaigns/active/                 Campanhas ats ativas + saldo do dia
applications/enqueue|claim|[id]   Fila (claim exclusivo com FOR UPDATE SKIP LOCKED)
applications/sweep/               Varredor: handoff vencido, tentativas esgotadas
resumes/[id], resumes/[id]/pdf    Currículo do dono da candidatura
credits/debit-flat/               Débito com channel=cloud
```
Chamam os **mesmos services** da API pública.

### Backend interno (`backend/modules/`)
Cada módulo segue o padrão: **Zod schema → Controller → Service**
- `resume` — CRUD de currículos (dados em JSONB no Postgres)
- `campaign` — criação e controle de campanhas LinkedIn/InfoJobs/ATS
- `credits` — saldo, débito flat idempotente por canal (`desktop` | `cloud`), transações
- `stripe` — integração com Stripe Billing (planos, créditos avulsos, upsells)
- `job` — vagas coletadas pelo engine local
- `job-posting` — catálogo global de vagas da nuvem (upsert em lote)
- `job-application` — candidaturas (inclui fila, `needs_user`, claim)
- `notification` — web push e e-mail (Resend)
- `report` — relatórios de execução por campanha
- `ab-test`

### Camada de cliente (`app/`)
`lib/api-client.ts` (fetch tipado + `ApiError`), hooks React Query-like (`hooks/use-campaigns`, `use-credits`, `use-resumes`, `use-subscription`, `use-campaign-metrics`), `lib/auth/` (Clerk client + server; `server/worker.ts` com `requireWorker`), `lib/constants/` (opções de campanha, planos, etc.), `lib/resume-pdf.ts` (gerador único do PDF do currículo, jsPDF), `lib/toast.tsx`, `CreditGateProvider` (bloqueia ações sem saldo).

### Autenticação
Clerk (`@clerk/nextjs`). O desktop autentica abrindo `/login?redirect_url=/desktop-auth/success` num `BrowserWindow` Electron e pegando o token via cookie após o redirect. `/api/internal(.*)` é rota pública no `proxy.ts` e se protege pelo `x-worker-token`.

### Stack
- Next.js 16.1 (App Router, Turbopack em dev)
- React 19
- Clerk 6 (auth)
- Prisma (`@repo/database`) → PostgreSQL
- Stripe 22 + Svix (webhooks)
- Resend + web-push (notificações)
- Sentry (`@sentry/nextjs` + `@repo/observability`)
- Zod 4 (validação em todos os layers)
- Tailwind CSS 3 + estilos inline (componentes de currículo)

---

## apps/desktop — Electron + React (caminho local)

### Função
Shell local que autentica o usuário, gerencia as **sessões de login** das plataformas e orquestra o engine RPA local. Não executa a automação diretamente: inicia o processo Python e acompanha a execução via WebSocket. Não fala com o worker da nuvem.

### Estrutura interna
```
electron/            Processo main do Electron
  main.ts            Entry point, cria a BrowserWindow, sobe o engine RPA
  ipc/               Handlers IPC (accounts, assistant, auth, campaigns, credits, engine, rpa, sessions, settings, window)
  services/
    auth-service            Fluxo de login Clerk no desktop
    session-service         Captura/validação de sessão via Playwright (storageState)
    session-heartbeat       Revalida sessões e pausa campanhas se expirarem
    rpa-process-service     Sobe/derruba o engine Python, handshake de porta, /health, restart
    rpa-events-service      Assina o WebSocket de eventos do run
    campaign-run-service    Inicia um run (monta storageState + PDF, chama POST /runs)
    resume-pdf-service      Baixa o PDF de /api/resumes/[id]/pdf (gerador único na web)
    backend-api-service     Cliente da API web
    campaign-service, credit-service, notification-service, assistant-service
  controllers/       Orquestração entre IPC e services (auth, campaign, session)
  store.ts           Estado persistido localmente (auth, configurações, runner)
src/                 Processo renderer (React + Vite)
  pages/runner/      Tela principal do runner (campanhas ativas)
  pages/login/       Tela de autenticação
  hooks/             use-campaign-actions, use-sessions, use-rpa-events, use-electron
  components/        CampaignCard, ConnectAccounts, SessionBadge, SessionRequiredModal…
shared/              Tipos compartilhados entre main e renderer (runner-types.ts)
```

### Sessões de login (Playwright)
Antes de aplicar, o usuário precisa logar em cada plataforma pelo próprio desktop. `captureSession()` abre um Chrome real (`channel: "chrome"`, args anti-automação) via `launchPersistentContext`, espera o login observando os cookies de autenticação (`li_at` no LinkedIn; cookie httpOnly de sessão no InfoJobs) e salva `storage-state.json` em `userData/sessions/<plataforma>`. `validateSession()` **não navega** — lê os cookies salvos e checa validade, porque LinkedIn/InfoJobs derrubam sessão em browser headless/requisição crua (ver memória `rpa-browser-anti-detection`). O `session-heartbeat` pausa as campanhas da plataforma cuja sessão expirou.

### Engine RPA como processo filho
`rpa-process-service` faz `spawn` do binário Python (venv em dev, PyInstaller empacotado em prod), lê a porta na linha `RPA_ENGINE_PORT=<n>` do stdout, valida com `/health` (Bearer token efêmero por processo) e reinicia com backoff se cair. Passa por env: `RPA_AUTH_TOKEN`, `RPA_USER_DATA_DIR`, `APLIQUEFY_WEB_URL`, `APLIQUEFY_WEB_TOKEN`.

### Fluxo de autenticação desktop
1. Usuário clica "Sign in with Clerk" → `runDesktopSignInFlow()` abre `BrowserWindow` popup
2. Popup carrega `${WEB_URL}/login?redirect_url=/desktop-auth/success`
3. Após login Clerk, redireciona para `/desktop-auth/success`
4. Desktop detecta a URL via `did-navigate`, busca token via `/api/desktop-auth/session` e fecha a janela

---

## apps/robots — Python (um pacote, dois processos)

| | `python -m rpa_engine` (local) | `python -m rpa_engine.cloud` (nuvem) |
|---|---|---|
| Entrada | FastAPI em `127.0.0.1`, porta aleatória | Loop asyncio, sem servidor HTTP |
| Quem chama | Desktop | Ninguém: puxa trabalho da fila |
| Navegador | Chrome local do usuário | Browserbase via CDP (1 sessão por candidatura) |
| Fala com a web via | `web_api/client.py` (token do usuário) | `cloud/internal_client.py` (`WORKER_API_TOKEN`) |

### Estrutura (`src/rpa_engine/`)
```
__main__.py            Entry point local: imprime RPA_ENGINE_PORT e sobe o uvicorn
server.py              build_app() — FastAPI, auth Bearer, /health, routers
config.py              Settings locais a partir de env vars
observability.py       Sentry (compartilhado pelos dois processos)
api/
  runs.py              POST /runs, DELETE /runs/{id}, GET /runs/{id}/status, WS /runs/{id}/events
runtime/
  orchestrator.py      Orquestra um run local (RunHandle: eventos, stop, subscribe)
  apply_agent.py       Agente de candidatura (browser-use) — reusado pela nuvem
  fit_gate.py          Nota de aderência vaga × currículo (compartilhado)
  state_machine.py     Estados/Outcome (compartilhado)
  daily_limit.py       Respeita o limite diário da campanha
  session_loader.py    Carrega o storageState capturado pelo desktop
engines/
  base.py              Contrato de engine
  linkedin/            engine.py + selectors.py
  infojobs/            engine.py + selectors.py
cognitive/prompts/
util/resume.py         normalize() do currículo (compartilhado)
web_api/client.py      WebApiClient — chama de volta a API Next.js
cloud/                 Worker da nuvem
  __main__.py          Sobe 4 tarefas: descoberta, matching, varredor, envio
  config.py            CloudSettings a partir do env
  internal_client.py   Cliente de /api/internal/*
  discovery/           ats_sources.py (APIs dos ATS), apify.py (LinkedIn via Apify), canonical.py, run.py
  matching.py          Termos, local, remoto, limite diário, fit gate por texto → enqueue
  apply.py             Ciclo de vida de uma candidatura (ADAPTERS: greenhouse, lever, ashby)
  adapters/            base.py (FormAdapter), greenhouse.py
  form_run.py          Preenche/envia formulário com um adapter
  agent.py             Fallback genérico (browser-use) para ATS sem adapter
  answers.py           Respostas às perguntas do formulário (LLM)
  browser.py           Sessão Browserbase: cdp_url, live view, solver de captcha
```

O PDF do currículo **não** é gerado aqui: o desktop baixa de `/api/resumes/[id]/pdf` e o worker de `/api/internal/resumes/[id]/pdf` (gerador único `apps/web/app/lib/resume-pdf.ts`).

### Fluxo de um run local
1. Desktop chama `POST /runs` com `{ campaignId, storageStatePath, resumePdfPath }`.
2. O `Orchestrator` lê runtime + limite diário da campanha via `WebApiClient` (`/api/campaigns/[id]/runtime`, `/daily-status`).
3. Para cada vaga: cria a candidatura (`POST /api/job-applications`), aplica com o engine da plataforma guiado pelo `apply_agent`, atualiza status (`PATCH /api/job-applications/[id]`) e debita crédito idempotente (`POST /api/credits/debit-flat`).
4. Emite eventos (`started`/`progress`/`finished`) pelo WebSocket `/runs/{id}/events`, que o desktop assina.

### Fluxo do worker da nuvem
| Tarefa | Frequência | O que faz |
|---|---|---|
| Descoberta | na subida + a cada `DISCOVERY_INTERVAL_HOURS` (24 h) | APIs dos ATS + Apify → upsert em `job_postings` |
| Matching | 1 h | Campanhas `ats` ativas → filtros + fit gate → `enqueue` |
| Envio | contínuo | `claim` de até `WORKER_CONCURRENCY` → Browserbase → `PATCH` + débito `channel=cloud` |
| Varredor | 5 min | `applications/sweep` (handoff vencido, tentativas esgotadas) |

Desafio visível (captcha/código) → espera o solver do Browserbase; se não resolver, `PATCH needs_user + liveViewUrl + needsUserUntil` → web push → usuário conclui em `/candidaturas/[id]/concluir`. Prazo vencido vira `failed` sem cobrar. Mais réplicas do worker funcionam sem mudança (claim exclusivo).

### Stack
- Python ≥ 3.11, gerenciado por **uv** (`pyproject.toml` / `uv.lock`)
- FastAPI + uvicorn (só local), Playwright, browser-use, httpx
- LLM via OpenAI SDK (`OPENAI_MODEL`, default `gpt-4.1-mini`)
- Browserbase (nuvem), Apify (descoberta LinkedIn), Sentry
- websockets, PyInstaller (empacotamento do local)

---

## packages/database — Prisma

### Modelos principais
| Modelo | Descrição |
|---|---|
| `User` | Conta Clerk, créditos, plan tier, assinatura Stripe (`stripeSubscriptionId`, `subscriptionStatus`, `currentPeriodEnd`) |
| `Resume` | Currículo (title + JSONB: personalInfo, experience, education, skills, idioms) |
| `Campaign` | Campanha vinculada a Resume + User (relação com Job, Report, JobApplication) |
| `CampaignLinkedin` | Config 1:1 com Campaign — parâmetros LinkedIn |
| `CampaignInfojobs` | Config 1:1 com Campaign — parâmetros InfoJobs |
| `CampaignAts` | Config 1:1 com Campaign — Sites de empresas (termos, local, modelo de trabalho, senioridade, termos excluídos) |
| `Job` | Vaga coletada pelo runner local (link único, empresa, posição, nº de candidaturas) |
| `JobPosting` | Catálogo global de vagas da nuvem (`job_postings`) |
| `AtsBoard` | Boards de empresas por ATS consultados na descoberta |
| `JobApplication` | Candidatura individual (pending/applied/failed/skipped/needs_user) — também é a fila da nuvem |
| `PushSubscription` | Assinaturas de web push |
| `Report` | Relatório agregado por campanha (totais, sucesso/falha, créditos usados/reembolsados) |
| `Transaction` | Histórico de créditos (`idempotencyKey` único, `metadata` JSON) |
| `CreditWeight` | Tabela de pesos de crédito por estágio (`stage`, `weight`, `label`) |
| `WebhookEvent` | Idempotência de eventos Stripe |

### Enums importantes
- `Platform`: `linkedin | infojobs | ats`
- `AppStatus`: inclui `needs_user` (handoff da nuvem)
- `status_campaign`: `active | paused | inactive`
- `TransactionType`: `PURCHASE | USAGE | BONUS | REFUND | SUBSCRIPTION_CREDIT | RESET`
- `BrazilState`: todos os 27 estados (usado no filtro InfoJobs)
- `IjSalary`, `IjRadius`, `IjJobArea`, `IjSeniority`, `IjContract`, `IjSchedule`, `IjPcd` — filtros InfoJobs
- `LinkedinSort`, `LinkedinDate`, `LinkedinExp`, `LinkedinJobType`, `LinkedinRemote` — filtros LinkedIn

Seed em `prisma/seed.ts` (ex.: `CreditWeight`).

---

## Sistema de Créditos

- Cada candidatura debita crédito via `debit-flat` (público para o engine local, interno para o worker), idempotente por `idempotencyKey` presa à candidatura
- O custo é decidido no servidor **por canal**: `COST_PER_APPLICATION` (desktop, default 1) e `CLOUD_COST_PER_APPLICATION` (nuvem); opcionais `CREDIT_COST_PER_QUESTION` e `CREDIT_COST_MAX_PER_APPLICATION`. Pesos por estágio em `CreditWeight`
- Planos (Stripe) liberam créditos mensais via webhook `customer.subscription.updated` (`SUBSCRIPTION_CREDIT` / `RESET`)
- Compras avulsas via Stripe Checkout creditam instantaneamente
- Falha não cobra (reembolso automático em `failed`; handoff vencido vira `failed` sem débito)

---

## Convenções do projeto

- **Validação**: Zod em todo boundary externo (API Route recebe, schema valida, service processa)
- **Erros**: API retorna `{ message, errorS/errorDesc }` — o frontend captura via `ApiError.details` e exibe `FormErrorBanner`
- **Datas**: formato `YYYY-MM` nos campos de currículo (mês/ano)
- **Campos `options`**: os arrays de opções dos selects DEVEM bater 1:1 com os enums do Prisma (ver `campaign-options.ts`)
- **Estilos**: Tailwind para campanhas/layout; inline styles (objeto `CSSProperties`) para componentes do formulário de currículo
- **Cores/tema**: claro (padrão, identidade da /lp) e escuro via `data-theme="dark"` no `<html>`. Use os tokens (`bg-canvas|surface|sunken|raised|overlay`, `border-line|line-strong`, `text-fg|muted`, `accent|accent-hover|accent-text|accent-soft`) — definidos em `apps/web/theme.palette.js` e `apps/desktop/src/styles/tokens.css`; em inline style, `rgb(var(--c-<token>))`. `slate-*` inverte no claro. Nunca hex fixo; `text-white` só sobre fundo de ação. A `/lp` usa as cores `ap-*` fixas.
- **Mobile**: telas da web precisam funcionar a 360px (o celular é a PWA; a nuvem é o caminho principal no mobile)
- **Monorepo**: imports cruzados via `@repo/database`, `@repo/ui`, `@repo/observability`
- **Anti-detecção**: sessões e runs locais usam Chrome real (`channel: "chrome"`) com args anti-automação; nunca validar sessão navegando em headless
- **Rotas internas**: só para o worker; sempre `requireWorker` e reusar os services existentes
- **LGPD**: currículo/respostas do usuário passam pelo Browserbase — ver §9 do SDD da nuvem antes de mexer no que é enviado ou gravado lá

---

## Variáveis de ambiente relevantes

**web:**
```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY / CLERK_WEBHOOK_SECRET
CLERK_DESKTOP_JWT_TEMPLATE / NEXT_PUBLIC_CLERK_JWT_TEMPLATE
DATABASE_URL
STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET / STRIPE_PRICE_*
NEXT_PUBLIC_API_URL   # default: /api
NEXT_PUBLIC_APP_URL
DESKTOP_WEB_URL       # URL base do web que o desktop usa para autenticar
WORKER_API_TOKEN      # token de serviço das rotas /api/internal
COST_PER_APPLICATION / CLOUD_COST_PER_APPLICATION
NEXT_PUBLIC_VAPID_PUBLIC_KEY (+ chave privada VAPID)   # web push
RESEND_API_KEY / EMAIL_FROM
OPENAI_API_KEY / OPENAI_MODEL / FISH_API_KEY / FISH_MODEL
SENTRY_DSN_WEB / NEXT_PUBLIC_SENTRY_DSN
```

**robots local (injetadas pelo desktop):**
```
RPA_AUTH_TOKEN        # Bearer efêmero exigido em toda request ao engine
RPA_USER_DATA_DIR     # userData do Electron (sessões, PDFs)
APLIQUEFY_WEB_URL     # base da API Next.js para os callbacks
APLIQUEFY_WEB_TOKEN   # token do usuário para autenticar na API web
OPENAI_API_KEY / OPENAI_MODEL   # default gpt-4.1-mini
FIT_MIN_SCORE
RPA_HEADLESS / RPA_SHOW_BROWSER / RPA_BROWSER_CHANNEL / RPA_SLOWMO / RPA_DEVTOOLS   # debug/execução
```

**worker da nuvem (Railway):**
```
APLIQUEFY_WEB_URL / WORKER_API_TOKEN          # obrigatórias
WORKER_ID / WORKER_CONCURRENCY (default 2)
BROWSER_PROVIDER_API_KEY / BROWSER_PROVIDER_PROJECT_ID   # Browserbase; sem elas o envio desliga
SUPPORTED_ATS (default greenhouse) / ATS_PROXY (default greenhouse,ashby)
APIFY_TOKEN / APIFY_LINKEDIN_ACTOR
DISCOVERY_INTERVAL_HOURS (24) / HANDOFF_TIMEOUT_MIN (10; 0 desliga o handoff)
OPENAI_API_KEY / SENTRY_DSN
```

---

## Qualidade: hooks e testes

Hooks em `.husky/` (Husky; o `npm install` liga via `prepare` → `core.hooksPath=.husky/_`; à mão: `npm run prepare`). Mensagens de commit seguem Conventional Commits (commitlint) e todo commit exige bump de `version` no `package.json` da raiz:

| Hook | Roda | Tempo |
|---|---|---|
| `pre-commit` | `check-version.sh` + `lint-staged` (eslint web, ruff robots) + `npm run test:unit` (web `*.test.ts` + robots pytest) | ~15 s |
| `commit-msg` | commitlint (`@commitlint/config-conventional`) | — |
| `pre-push` | `npm run typecheck` + `npm run test:regression` (unitários + fila da nuvem num Postgres descartável em Docker) | ~30 s |
| `post-commit` | atualiza `.claude/handoff.md` em background | — |

Skills do projeto (substituem as do Central de Notas aqui): `apliquefy-testes` (unitário), `apliquefy-regressao` (integração/E2E) e `apliquefy-arquitetura` (camadas e onde cada coisa mora).
