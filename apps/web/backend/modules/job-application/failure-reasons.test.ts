/**
 * npx tsx backend/modules/job-application/failure-reasons.test.ts
 *
 * Os relatórios mostram "por que foram puladas" e "por que falharam" em blocos separados.
 * Se o agrupamento misturar os status, o usuário lê culpa do site como filtro dele (e vice-versa).
 */
import assert from "node:assert/strict"
import { classifyErrorLog, groupFailureReasons } from "./failure-reasons"

assert.equal(classifyErrorLog("FIT: nota 40"), "Baixa aderência à vaga")
assert.equal(classifyErrorLog(null), "Sem detalhe")

const rows = [
    { status: "skipped", errorLog: "FIT: nota 40", count: 5 },
    { status: "skipped", errorLog: "FIT: nota 30", count: 2 },
    { status: "failed", errorLog: "BLOQUEIO: captcha", count: 3 },
    { status: "failed", errorLog: "FIT: nota 10", count: 1 },
    { status: "applied", errorLog: null, count: 99 }, // nunca entra
]
const out = groupFailureReasons(rows)

assert.deepEqual(out.failureReasonsByStatus.skipped, [{ reason: "Baixa aderência à vaga", count: 7 }])
assert.deepEqual(out.failureReasonsByStatus.failed, [
    { reason: "Site bloqueou o robô", count: 3 },
    { reason: "Baixa aderência à vaga", count: 1 },
])
// formato antigo: failed + skipped somados
assert.deepEqual(out.failureReasons, [
    { reason: "Baixa aderência à vaga", count: 8 },
    { reason: "Site bloqueou o robô", count: 3 },
])
assert.deepEqual(groupFailureReasons([]).failureReasonsByStatus, { skipped: [], failed: [] })

console.log("ok failure-reasons")
