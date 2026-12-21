/**
 * npx tsx backend/modules/job-posting/posting-terms.test.ts
 *
 * A descoberta só grava vaga cujo título casa com termos de campanha ativa. Se este
 * casamento falhar para mais, o Neon enche de novo (foi 1 GB de vaga sem uso); se
 * falhar para menos, a campanha deixa de ver vaga que deveria.
 */
import assert from "node:assert/strict"
import { termGroups, titleMatches } from "./posting-terms"

assert.deepEqual(termGroups("Engenheiro de Dados, data engineer"), [["engenheiro", "dados"], ["data", "engineer"]])
assert.deepEqual(termGroups(""), [])
assert.deepEqual(termGroups(null), [])

const groups = termGroups("engenheiro de dados; data engineer")
assert.ok(titleMatches("Senior Data Engineer (Remote)", groups))
assert.ok(titleMatches("Engenheiro(a) de Dados Pleno", groups))
assert.ok(!titleMatches("Data Analyst", groups), "só uma das palavras não basta")
assert.ok(!titleMatches("Frontend Engineer", groups))
assert.ok(!titleMatches("qualquer coisa", []), "sem termos, nada casa")

console.log("ok posting-terms")
