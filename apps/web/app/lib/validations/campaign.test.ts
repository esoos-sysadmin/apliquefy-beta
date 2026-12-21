/**
 * npx tsx app/lib/validations/campaign.test.ts
 *
 * PATCH /campaigns/[id]: aceita atualização parcial (só nome, só limite…) e a config ATS com as
 * mesmas regras da criação; recusa o inválido. atsConfig substitui a config inteira.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { updateCampaignSchema } from "./campaign";

const ats = { searchTerms: "Engenheiro de IA", locationTerm: "Recife", workModels: ["remote"], seniorities: ["mid"], excludeTerms: ["vendas"], atsAllowlist: [], fitMinScore: 60 };

test("aceita atualização parcial", () => {
    assert.ok(updateCampaignSchema.safeParse({ name: "Nova campanha" }).success);
    assert.ok(updateCampaignSchema.safeParse({ dailyLimit: 200 }).success);
    assert.ok(updateCampaignSchema.safeParse({ atsConfig: ats }).success);
});

test("config ATS: omitido vira o padrão da criação (substitui a config inteira)", () => {
    const parsed = updateCampaignSchema.parse({ atsConfig: { searchTerms: "dados" } });
    assert.deepEqual(parsed.atsConfig, { searchTerms: "dados", workModels: [], seniorities: [], excludeTerms: [], atsAllowlist: [], fitMinScore: 0 });
});

test("recusa corpo vazio e campos inválidos", () => {
    assert.ok(!updateCampaignSchema.safeParse({}).success);
    assert.ok(!updateCampaignSchema.safeParse({ name: "ab" }).success);
    assert.ok(!updateCampaignSchema.safeParse({ dailyLimit: 201 }).success);
});

test("config ATS recusa as regras da criação", () => {
    const bad = (patch: object) => !updateCampaignSchema.safeParse({ atsConfig: { ...ats, ...patch } }).success;
    assert.ok(bad({ searchTerms: "a" }));
    assert.ok(bad({ searchTerms: "x".repeat(201) }));
    assert.ok(bad({ locationTerm: "R" }));
    assert.ok(bad({ workModels: ["orbit"] }));
    assert.ok(bad({ excludeTerms: Array(21).fill("x") }));
    assert.ok(bad({ excludeTerms: ["x".repeat(61)] }));
    assert.ok(bad({ atsAllowlist: ["linkedin"] }));
    assert.ok(bad({ fitMinScore: 101 }));
});
