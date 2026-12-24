/**
 * npx tsx --test backend/modules/access/access.test.ts
 *
 * Paywall: sem plano ativo → páginas redirecionam e API responde 402; com plano passa;
 * usuário ausente em `users` é criado. Banco mockado.
 */
import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:1/mock" // o Prisma só conecta na 1ª query; o teste a mocka

/* eslint-disable @typescript-eslint/no-require-imports */
const { ensureUser, hasActivePlan, paywallDecision, resetAccessCache, userHasActivePlan } = require("./access") as typeof import("./access")
const { prisma } = require("@repo/database") as typeof import("@repo/database")

let row: { subscriptionStatus: string | null } | null
let created: unknown[]
let finds: number

beforeEach(() => {
    row = null
    created = []
    finds = 0
    resetAccessCache()
    Object.assign(prisma.user, {
        findUnique: async () => { finds++; return row },
        upsert: async (args: { create: { subscriptionStatus: string } }) => {
            created.push(args.create)
            row = { subscriptionStatus: args.create.subscriptionStatus }
            return row
        },
    })
})

describe("regra de plano ativo", () => {
    it("só 'active' conta", () => {
        assert.equal(hasActivePlan("active"), true)
        for (const s of ["pending", "past_due", "canceled", "trialing", null, undefined]) assert.equal(hasActivePlan(s), false)
    })
})

describe("paywallDecision", () => {
    it("sem plano: página do app redireciona, API responde 402", () => {
        for (const p of ["/inicio", "/campanhas", "/curriculos/novo", "/relatorios", "/desktop", "/candidaturas/1/concluir"]) assert.equal(paywallDecision(p, false), "redirect", p)
        for (const p of ["/api/resumes", "/api/campaigns/1", "/api/job-applications", "/api/reports", "/api/credits/debit-flat", "/api/ai/openai/x"]) assert.equal(paywallDecision(p, false), "deny", p)
    })
    it("sem plano: libera conta, assinatura, checkout/portal/upgrade e saldo", () => {
        for (const p of ["/conta", "/conta/sair", "/assinatura", "/assinatura/pacotes", "/api/stripe", "/api/stripe/checkout", "/api/stripe/upgrade/preview", "/api/credits/balance", "/api/credits/history", "/api/lp/oto"]) {
            assert.equal(paywallDecision(p, false), "allow", p)
        }
    })
    it("com plano: tudo passa", () => {
        for (const p of ["/inicio", "/api/resumes", "/api/campaigns"]) assert.equal(paywallDecision(p, true), "allow", p)
    })
})

describe("userHasActivePlan", () => {
    it("sem plano ('pending') → false; ativo → true", async () => {
        row = { subscriptionStatus: "pending" }
        assert.equal(await userHasActivePlan("u1", async () => "a@b.c"), false)
        row = { subscriptionStatus: "active" }
        assert.equal(await userHasActivePlan("u1", async () => "a@b.c"), true)
    })
    it("ativo fica em cache (não consulta o banco de novo)", async () => {
        row = { subscriptionStatus: "active" }
        await userHasActivePlan("u1", async () => undefined)
        const before = finds
        assert.equal(await userHasActivePlan("u1", async () => undefined), true)
        assert.equal(finds, before)
    })
    it("usuário ausente em users é criado (pending, 0 créditos, sem customer) e fica sem plano", async () => {
        assert.equal(await userHasActivePlan("u2", async () => "novo@x.com"), false)
        assert.deepEqual(created, [{ id: "u2", email: "novo@x.com", credits: 0, subscriptionStatus: "pending" }])
    })
    it("ausente e sem e-mail no Clerk: não cria e bloqueia", async () => {
        assert.equal(await userHasActivePlan("u3", async () => undefined), false)
        assert.equal(created.length, 0)
    })
})

describe("falha fechado (item 5)", () => {
    it("ensureUser lançando (e-mail de outro id) → trata como sem plano, sem derrubar", async () => {
        Object.assign(prisma.user, { upsert: async () => { throw Object.assign(new Error("dup email"), { code: "P2002" }) } })
        const log = console.error
        console.error = () => {}
        try {
            assert.equal(await userHasActivePlan("u6", async () => "dup@x.com"), false)
            assert.equal(await userHasActivePlan("u6", async () => { throw new Error("clerk fora") }), false)
        } finally {
            console.error = log
        }
    })
    it("e as páginas livres continuam acessíveis nesse caso", () => {
        assert.equal(paywallDecision("/conta", false), "allow")
        assert.equal(paywallDecision("/inicio", false), "redirect")
        assert.equal(paywallDecision("/api/resumes", false), "deny")
    })
})

describe("ensureUser", () => {
    it("corrida (P2002 com a linha já criada) não explode", async () => {
        row = { subscriptionStatus: "pending" }
        Object.assign(prisma.user, { upsert: async () => { throw Object.assign(new Error("dup"), { code: "P2002" }) } })
        await ensureUser("u4", "a@b.c")
    })
    it("P2002 sem a linha (e-mail de outro id) propaga o erro", async () => {
        Object.assign(prisma.user, { upsert: async () => { throw Object.assign(new Error("dup"), { code: "P2002" }) } })
        await assert.rejects(ensureUser("u5", "a@b.c"))
    })
})
