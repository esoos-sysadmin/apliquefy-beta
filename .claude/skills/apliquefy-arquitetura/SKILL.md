---
name: apliquefy-arquitetura
description: Use SEMPRE no Apliquefy ao criar ou mover arquivo estrutural (rota em app/api, service em backend/modules, hook, client service, página, módulo do robots ou do desktop), mudar contrato entre camadas (payload da API, assinatura de service, tipos compartilhados, contrato web↔worker), adicionar dependência, refatorar, organizar pastas ou quebrar arquivo grande — inclusive quando disserem "arquitetura", "clean code", "SOLID", "camadas", "manutenibilidade", "onde coloco isso?". Neste repositório substitui a architecture-guardian (que é do Central de Notas).
---

# Arquitetura (Apliquefy)

Adaptada da `architecture-guardian`. Objetivo: cada regra mora num lugar só, cada camada conhece só a de dentro, e a mudança fica do tamanho da tarefa. Reorganizar pastas só quando o usuário pedir, em PR próprio, sem misturar com feature.

## 1. Camadas da web (`apps/web`)
| Camada | Onde | Pode importar | Não pode |
|---|---|---|---|
| Página/componente | `app/(frontend)`, `app/(landing)`, `app/components` | hooks, `app/lib` (puro), tipos | `fetch` direto, `@repo/database` |
| Hook | `app/hooks/use-*.ts` | `app/client/*.service.ts` | `@repo/database` |
| Client service | `app/client/*.service.ts` | `app/lib/api-client.ts` | lógica de negócio |
| Rota | `app/api/**/route.ts` | auth (Clerk ou `lib/auth/server/worker.ts`), service | Prisma direto, regra de negócio |
| Regra/serviço | `backend/modules/<feature>/<feature>.service.ts` | `@repo/database`, validações zod de `app/lib/validations` | `next/*`, `NextResponse` |

- Rota é fina: autentica, lê o corpo, chama o service com `userId` primeiro, traduz `success:false` em 400 e exceção em 500.
- Rotas internas (`app/api/internal/*`) chamam **os mesmos services** das públicas (ADR-01); só a autenticação muda.
- Dívida conhecida: 7 rotas acessam Prisma direto (`grep -rln "@repo/database" apps/web/app/api`). Não aumente esse número; mova para o service quando tocar na rota.

## 2. Robots (`apps/robots/src/rpa_engine`)
- `engines/<plataforma>/`: RPA do desktop (LinkedIn, InfoJobs). `cloud/`: worker da nuvem (descoberta, fila, adapters de ATS). `runtime/`: agente e fit gate compartilhados. `web_api/`: único cliente HTTP da web.
- Regra de crédito e reembolso vive só no TypeScript; o Python nunca fala com o Postgres.

## 3. Desktop (`apps/desktop`)
- `electron/` (processo main: services, controllers, ipc) e `src/` (React) só conversam pelo `preload.ts`/IPC. `src/` nunca importa `electron`.

## 4. Princípios aplicados
- Sem interface com uma implementação só, sem factory para um produto. Dublê de teste entra pelo parâmetro.
- Arquivo passou de ~400 linhas e mistura responsabilidades? Proponha a quebra; não quebre sem pedir.
- Dependência nova: pergunte antes. Primeiro veja se stdlib, plataforma ou algo já instalado resolve.
- Nomes: `kebab-case.ts` na web, `snake_case.py` no robots; siga a língua do arquivo vizinho.

## 5. Checagem antes de terminar
```bash
grep -rln "@repo/database" apps/web/app/api | wc -l   # não pode subir (hoje 7)
grep -rn "next/server" apps/web/backend                # deve ser vazio
grep -rn "from ['\"]electron['\"]" apps/desktop/src    # deve ser vazio
```
