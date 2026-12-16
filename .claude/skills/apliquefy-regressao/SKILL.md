---
name: apliquefy-regressao
description: Use no Apliquefy quando o usuário pedir teste de regressão, integração, ponta a ponta (E2E), Playwright de tela, validação de fluxo completo (currículo → campanha → candidatura → débito), quando o hook de pre-push falhar, ou antes de abrir PR de feature que mexe em banco, fila da nuvem ou tela. Neste repositório substitui a e2e-regression-suite (que é do Central de Notas).
---

# Regressão (Apliquefy)

Adaptada da `e2e-regression-suite`. O push roda `.githooks/pre-push`: `npm run check-types` + `npm run test:regression` (`scripts/regression.sh`).

## 1. O que a regressão roda hoje
1. `npm run test:unit` (web + robots).
2. Integração: sobe um Postgres **descartável** em Docker (`127.0.0.1:55432`, `postgres:16-alpine`), aplica as migrations e roda `apps/web/backend/cloud-queue.int.ts` (claim, débito da nuvem, token interno). O container some no fim.

Pré-requisito: Docker de pé. Sem Docker, pare e avise; não rode integração em outro banco.

## 2. Regras de banco (bloqueantes)
- Teste que grava ou apaga **nunca** aponta para o Neon. O `cloud-queue.int.ts` recusa qualquer URL fora de `127.0.0.1:55432`; todo `*.int.ts` novo copia essa trava.
- Novo teste de integração: `apps/web/**/<nome>.int.ts` e uma linha no script `test:integration` de `apps/web/package.json`.

## 3. E2E de tela (ainda não existe)
- `@playwright/test` não está instalado: **pergunte antes de instalar** (dependência nova).
- Login é Clerk: use o Testing Token do Clerk + um usuário de teste da instância Development, credenciais só no `.env` (nunca no spec).
- Jornada principal a cobrir primeiro: criar currículo → criar campanha "Sites de empresas" → ver na lista; depois relatórios.
- Specs em `apps/web/e2e/<jornada>.spec.ts`, seletores por papel/rótulo (`getByRole`, `getByLabel`), sem `waitForTimeout` fixo.

## 4. Quando falhar
- Leia o primeiro erro, não o último. Log longo (>200 linhas): `jev_compact` antes de ler.
- Corrija a causa e rode `npm run test:regression` de novo. Pular com `--no-verify` só com o usuário pedindo.
