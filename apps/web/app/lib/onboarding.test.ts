/**
 * npx tsx app/lib/onboarding.test.ts
 *
 * O Início decide o que mostrar só com isto: qual passo é o "agora", quais travam
 * e quando o guia some. Um erro aqui deixa o usuário novo sem saber por onde começar.
 */
import assert from "node:assert/strict";
import { onboardingProgress } from "./onboarding";

const states = (p: ReturnType<typeof onboardingProgress>) => p.steps.map((s) => s.state);

// conta nova: só o currículo está liberado
const fresh = onboardingProgress([], []);
assert.deepEqual(states(fresh), ["current", "locked", "locked"]);
assert.equal(fresh.doneCount, 0);
assert.equal(fresh.complete, false);

// tem currículo: a campanha vira o passo atual
assert.deepEqual(states(onboardingProgress([{}], [])), ["done", "current", "locked"]);

// campanha criada mas pausada: falta ativar
assert.deepEqual(states(onboardingProgress([{}], [{ status: "paused" }])), ["done", "done", "current"]);

// tudo feito: o guia some
const all = onboardingProgress([{}], [{ status: "paused" }, { status: "active" }]);
assert.deepEqual(states(all), ["done", "done", "done"]);
assert.equal(all.complete, true);

// apagou o currículo mas a campanha segue ativa: só o currículo volta a ser o passo atual
assert.deepEqual(states(onboardingProgress([], [{ status: "active" }])), ["current", "done", "done"]);

console.log("ok onboarding");
