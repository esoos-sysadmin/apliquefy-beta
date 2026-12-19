---
name: apliquefy-testes
description: Use SEMPRE que for criar, implementar ou atualizar teste unitário no Apliquefy — service ou função pura da web (apps/web, Next/TS) ou do engine/worker Python (apps/robots) — inclusive quando a tarefa disser "testar", "cobrir com teste", "TDD", "spec" ou implementar regra de negócio descrita em docs/*.md. Neste repositório substitui a feature-unit-tdd (que é do Central de Notas, NestJS/Jest).
---

# Testes unitários (Apliquefy)

Adaptada da `feature-unit-tdd`. O commit roda `npm run test:unit` (hook `.githooks/pre-commit`): teste vermelho bloqueia o commit.

## 1. Fonte das regras
- As regras estão nos SDDs de `docs/` (`impl-sdd-nuvem.md`, `SDD-observabilidade.md`) e nas specs de `docs/superpowers/specs/`. Leia a seção da feature antes do primeiro teste; cada regra vira pelo menos um caso.
- Regra ambígua ou ausente: pergunte, não invente o comportamento esperado.

## 2. Onde e como
| Parte | Arquivo | Estilo | Rodar só ele |
|---|---|---|---|
| web (`apps/web`) | `<modulo>.test.ts` ao lado do código | script com `node:assert/strict` no topo do arquivo; sai ≠ 0 se falhar | `cd apps/web && npx tsx <arquivo>` |
| robots (`apps/robots`) | `tests/test_<area>.py` | pytest, `asyncio_mode = auto` (async def test_… sem decorator) | `cd apps/robots && uv run python -m pytest -q tests/<arquivo> -k <nome>` |

- `*.test.ts` entra sozinho no `test:unit` da web (glob). Nada de banco aqui: teste que grava no Postgres é **integração** (`*.int.ts`, ver `apliquefy-regressao`).
- Cabeçalho de 2–4 linhas no arquivo dizendo o contrato que ele trava (como em `resume-pdf.test.ts`).

## 3. Dublês
- **Mock só de fronteira externa:** Prisma/`fetch`/OpenAI/Browserbase/Stripe, relógio. No Python, fakes pequenos à mão (`_FakeClient`, `_FakePage` em `tests/test_cloud_apply.py`), sem framework de mock.
- **Nunca** mock de função pura do próprio projeto nem de objeto de domínio.
- Dados fictícios sempre (nomes, e-mails, telefones inventados). Nunca copie currículo ou dado real de usuário do banco.

## 4. Casos mínimos por regra
1. **Caminho feliz** — entrada válida → saída/efeito esperado.
2. **Borda** — limite exato (inclusivo/exclusivo), lista vazia, campo opcional ausente.
3. **Erro** — entrada inválida → `success: false`/400 (web) ou exceção tratada (robots); falha da fronteira externa → o comportamento documentado (fail-open/fail-closed).
4. **Dinheiro e segurança** (crédito, débito idempotente, token interno, SSRF): um caso que falha se a trava sumir.

## 5. Antes de terminar
- `npm run test:unit` na raiz verde (é o que o hook roda).
- Teste que nunca ficou vermelho não prova nada: quebre a regra de propósito uma vez e veja falhar.
