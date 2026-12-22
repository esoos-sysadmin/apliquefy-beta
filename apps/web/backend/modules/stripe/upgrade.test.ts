/**
 * npx tsx --test backend/modules/stripe/upgrade.test.ts
 *
 * Upgrade de plano: só com assinatura ativa e só para plano de tier maior; preço vindo do servidor;
 * troca no item existente; créditos proporcionais ao ciclo, limitados por um teto por ciclo (anti-farm);
 * webhook idempotente e baseado no estado ATUAL da Stripe. Stripe e banco mockados: nada real.
 */
import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

process.env.STRIPE_SECRET_KEY = "sk_test_mock"
process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:1/mock" // o Prisma só conecta na 1ª query; o teste a mocka
process.env.STRIPE_PRICE_STARTER = "price_starter"
process.env.STRIPE_PRICE_PROFESSIONAL = "price_pro"
process.env.STRIPE_PRICE_ENTERPRISE = "price_ent"

// require (não import): as env acima precisam existir antes de app/lib/stripe carregar
/* eslint-disable @typescript-eslint/no-require-imports */
const { checkUpgrade, effectiveCeilingTier, upgradeCredits, upgradeErrorStatus } = require("./upgrade-rules") as typeof import("./upgrade-rules")
const { stripeService } = require("./stripe.service") as typeof import("./stripe.service")
const { stripe } = require("../../../app/lib/stripe") as typeof import("../../../app/lib/stripe")
const { prisma } = require("@repo/database") as typeof import("@repo/database")
const { getPlanBySlug } = require("../../../app/lib/constants/plans") as typeof import("../../../app/lib/constants/plans")

const PRO = getPlanBySlug("professional")!
const ENT = getPlanBySlug("enterprise")!
const START = 1_800_000_000 // início do ciclo (s)
const END = START + 30 * 86_400 // fim do ciclo (s)
const HALF = START + 15 * 86_400

describe("checkUpgrade (regras puras)", () => {
    it("aceita subir de plano com assinatura ativa", () => {
        assert.equal(checkUpgrade({ subscriptionStatus: "active", currentSlug: "professional", targetSlug: "enterprise" }).ok, true)
    })
    it("recusa status diferente de active", () => {
        for (const status of ["past_due", "canceled", null]) {
            const r = checkUpgrade({ subscriptionStatus: status, currentSlug: "starter", targetSlug: "enterprise" })
            assert.deepEqual(r.ok === false && r.code, "FORBIDDEN")
        }
    })
    it("recusa mesmo plano e downgrade", () => {
        for (const target of ["professional", "starter"]) {
            const r = checkUpgrade({ subscriptionStatus: "active", currentSlug: "professional", targetSlug: target })
            assert.deepEqual(r.ok === false && r.code, "CONFLICT")
        }
    })
    it("recusa plano desconhecido", () => {
        const r = checkUpgrade({ subscriptionStatus: "active", currentSlug: "starter", targetSlug: "inexistente" })
        assert.deepEqual(r.ok === false && r.code, "NOT_FOUND")
    })
})

describe("créditos do upgrade (proporcional + teto do ciclo)", () => {
    const base = { target: ENT, ceilingTier: PRO.tier, periodStartMs: START * 1000, periodEndMs: END * 1000 }
    it("é proporcional ao tempo restante do ciclo", () => {
        assert.equal(upgradeCredits({ ...base, atMs: START * 1000 }), 3500) // início: diferença cheia
        assert.equal(upgradeCredits({ ...base, atMs: HALF * 1000 }), 1750) // metade
        assert.equal(upgradeCredits({ ...base, atMs: END * 1000 }), 0) // fim do ciclo
        assert.equal(upgradeCredits({ ...base, atMs: (END + 999) * 1000 }), 0) // nunca negativo
    })
    it("não credita plano igual ou abaixo do teto", () => {
        assert.equal(upgradeCredits({ ...base, atMs: HALF * 1000, ceilingTier: ENT.tier }), 0)
        assert.equal(upgradeCredits({ ...base, atMs: HALF * 1000, target: PRO, ceilingTier: ENT.tier }), 0)
    })
    it("o teto vale só no ciclo em que foi gravado; renovação volta ao tier do plano", () => {
        const user = { cycleMaxTier: 3, cycleMaxTierEnd: new Date(END * 1000) }
        assert.equal(effectiveCeilingTier(user, 2, new Date(END * 1000)), 3)
        assert.equal(effectiveCeilingTier(user, 2, new Date((END + 30 * 86_400) * 1000)), 2) // ciclo novo
        assert.equal(effectiveCeilingTier({ cycleMaxTier: 0, cycleMaxTierEnd: null }, 2, new Date(END * 1000)), 2)
    })
})

// ---------- banco e Stripe falsos, com estado ----------
type DbUser = {
    id: string; planTier: string; credits: number; subscriptionStatus: string | null; currentPeriodEnd: Date | null
    cycleMaxTier: number; cycleMaxTierEnd: Date | null; upgradeLockedAt: Date | null
    stripeSubscriptionId: string; gatewayCustomerId: string
}
type Ledger = { amount: number; idempotencyKey?: string }
type Inv = { id: string; status: string; billing_reason: string; created: number; lines: { data: { pricing: { price_details: { price: string } }; amount: number }[] } } | null
const calls = { update: [] as unknown[][], create: 0, checkout: 0 }
let db: DbUser
let ledger: Ledger[]
let stripeState: { price: string; status: string; invoice: Inv; cancelAtPeriodEnd: boolean }

function apply(data: Record<string, unknown>) {
    for (const [k, v] of Object.entries(data)) {
        const cur = (db as Record<string, unknown>)[k]
        ;(db as Record<string, unknown>)[k] = v && typeof v === "object" && "increment" in v ? (cur as number) + (v as { increment: number }).increment : v
    }
}
const same = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b)
const matches = (where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => k === "OR" || same((db as Record<string, unknown>)[k], v))

function stripeSub() {
    return {
        id: "sub_1", customer: "cus_1", status: stripeState.status,
        cancel_at_period_end: stripeState.cancelAtPeriodEnd, cancel_at: null,
        items: { data: [{ id: "si_1", price: { id: stripeState.price }, current_period_start: START, current_period_end: END }] },
        latest_invoice: stripeState.invoice,
    }
}

function installFakes() {
    Object.assign(prisma.user, {
        findUnique: async () => ({ ...db }),
        findFirst: async () => ({ ...db }),
        update: async ({ data }: { data: Record<string, unknown> }) => apply(data),
        updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
            // trava de upgrade: o OR só admite upgradeLockedAt nulo ou vencido
            if ("OR" in where && db.upgradeLockedAt && db.upgradeLockedAt.getTime() > Date.now() - 120_000) return { count: 0 }
            if (!matches(where)) return { count: 0 }
            apply(data)
            return { count: 1 }
        },
    })
    const create = async ({ data }: { data: Ledger }) => {
        if (data.idempotencyKey && ledger.some((l) => l.idempotencyKey === data.idempotencyKey)) throw new Error("unique idempotencyKey")
        ledger.push(data)
    }
    Object.assign(prisma.transaction, {
        create,
        findFirst: async ({ where }: { where: { idempotencyKey: string } }) => ledger.find((l) => l.idempotencyKey === where.idempotencyKey) ?? null,
    })
    Object.assign(prisma, {
        $transaction: async (arg: unknown) =>
            Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => Promise<unknown>)({ user: prisma.user, transaction: { create } }),
    })
    Object.assign(stripe.subscriptions, {
        retrieve: async () => stripeSub(),
        create: async () => { calls.create++ },
        update: async (...args: unknown[]) => {
            calls.update.push(args)
            stripeState.price = "price_ent"
            stripeState.invoice = paidUpdate()
            return stripeSub()
        },
    })
    Object.assign(stripe.checkout.sessions, { create: async () => { calls.checkout++ } })
}

function reset(overrides: Partial<DbUser> = {}, state: Partial<typeof stripeState> = {}) {
    calls.update = []; calls.create = 0; calls.checkout = 0
    ledger = []
    db = {
        id: "u1", planTier: "professional", credits: 180, subscriptionStatus: "active", currentPeriodEnd: new Date(END * 1000),
        cycleMaxTier: 0, cycleMaxTierEnd: null, upgradeLockedAt: null, stripeSubscriptionId: "sub_1", gatewayCustomerId: "cus_1", ...overrides,
    }
    stripeState = { price: "price_pro", status: "active", invoice: { id: "in_cycle", status: "paid", billing_reason: "subscription_cycle", created: START, lines: { data: [] } }, cancelAtPeriodEnd: false, ...state }
    installFakes()
}
const snapshot = () => ({ id: "sub_1" }) as never // o handler ignora o snapshot e reconsulta a Stripe
// fatura paga da troca, com a linha do plano novo (price_ent por padrão)
const paidUpdate = (created = HALF, price = "price_ent", id = "in_upgrade", amount = 1000): Inv => ({
    id, status: "paid", billing_reason: "subscription_update", created, lines: { data: [{ pricing: { price_details: { price } }, amount }] },
})

describe("upgradeSubscription", () => {
    beforeEach(() => reset())

    it("não chama a Stripe quando a assinatura não está ativa", async () => {
        reset({ subscriptionStatus: "past_due" })
        const r = await stripeService.upgradeSubscription("u1", "enterprise")
        assert.equal(r.success, false)
        assert.equal(calls.update.length + calls.create + calls.checkout, 0)
    })

    it("não faz downgrade nem repete o mesmo plano", async () => {
        for (const target of ["starter", "professional"]) assert.equal((await stripeService.upgradeSubscription("u1", target)).success, false)
        assert.equal(calls.update.length, 0)
    })

    it("recusa quando a Stripe mostra que o plano atual já é o novo (banco defasado)", async () => {
        reset({}, { price: "price_ent" })
        assert.equal((await stripeService.upgradeSubscription("u1", "enterprise")).success, false)
        assert.equal(calls.update.length, 0)
    })

    it("recusa assinatura de outro cliente", async () => {
        reset({ gatewayCustomerId: "cus_outro" })
        assert.equal((await stripeService.upgradeSubscription("u1", "enterprise")).success, false)
        assert.equal(calls.update.length, 0)
    })

    it("recusa quando a assinatura está marcada para cancelar no fim do ciclo (409)", async () => {
        reset({}, { cancelAtPeriodEnd: true })
        const r = await stripeService.upgradeSubscription("u1", "enterprise")
        assert.equal(r.success === false && r.code, "CONFLICT")
        assert.match(r.success === false ? r.message : "", /cancelar/)
        assert.equal(calls.update.length, 0)
    })

    it("não roda dois upgrades ao mesmo tempo (trava por usuário) e libera a trava no fim", async () => {
        reset({ upgradeLockedAt: new Date() })
        const blocked = await stripeService.upgradeSubscription("u1", "enterprise")
        assert.equal(blocked.success === false && blocked.code, "CONFLICT")
        assert.equal(calls.update.length, 0)

        reset()
        const ok = await stripeService.upgradeSubscription("u1", "enterprise")
        assert.equal(ok.success, true)
        assert.equal(db.upgradeLockedAt, null)
    })

    it("assinatura inexistente na Stripe (resource_missing) vira 409 claro, sem tocar no banco, e libera a trava", async () => {
        const missing = Object.assign(new Error("No such subscription: 'sub_1'"), { code: "resource_missing", statusCode: 404 })
        const orig = stripe.subscriptions.retrieve
        Object.assign(stripe.subscriptions, { retrieve: async () => { throw missing } })
        try {
            const up = await stripeService.upgradeSubscription("u1", "enterprise")
            assert.deepEqual(up.success === false && [up.code, upgradeErrorStatus(up.code), /Assine de novo/.test(up.message)], ["CONFLICT", 409, true])
            const pv = await stripeService.previewUpgrade("u1", "enterprise")
            assert.deepEqual(pv.success === false && [pv.code, upgradeErrorStatus(pv.code)], ["CONFLICT", 409])
            assert.equal(db.upgradeLockedAt, null) // trava liberada
            assert.equal(db.stripeSubscriptionId, "sub_1") // nada apagado
            assert.equal(calls.update.length, 0)
        } finally {
            Object.assign(stripe.subscriptions, { retrieve: orig })
        }
    })

    it("sobe de plano no item existente (preço do servidor, proration) e credita o proporcional uma vez", async () => {
        const r = await stripeService.upgradeSubscription("u1", "enterprise")
        assert.equal(r.success, true)
        const [subId, params, options] = calls.update[0] as [string, Record<string, unknown>, { idempotencyKey: string }]
        assert.equal(subId, "sub_1")
        assert.deepEqual(params.items, [{ id: "si_1", price: "price_ent" }])
        assert.equal(params.proration_behavior, "always_invoice")
        assert.equal(params.payment_behavior, "error_if_incomplete")
        assert.ok(options.idempotencyKey.startsWith("upgrade:sub_1:"))
        assert.equal(calls.create + calls.checkout, 0, "nunca cria assinatura nova")
        assert.equal(r.success && r.data.creditsAdded, 1750) // metade do ciclo: 3500 / 2
        assert.equal(db.credits, 180 + 1750)
        assert.equal(db.planTier, "enterprise")
    })
})

describe("webhook customer.subscription.updated", () => {
    beforeEach(() => reset())

    it("evento repetido do mesmo upgrade não credita de novo", async () => {
        stripeState = { ...stripeState, price: "price_ent", invoice: paidUpdate() }
        await stripeService.handleSubscriptionUpdated(snapshot())
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.credits, 180 + 1750)
        assert.equal(ledger.length, 1)
    })

    it("downgrade → upgrade no mesmo ciclo não credita de novo", async () => {
        // 1) Enterprise com créditos já dados no ciclo (renovação) faz downgrade imediato no portal
        reset({ planTier: "enterprise", credits: 5000, cycleMaxTier: 3, cycleMaxTierEnd: new Date(END * 1000) }, { price: "price_pro" })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(db.credits, 5000, "downgrade não mexe no saldo")
        // 2) volta para Enterprise pagando proporção (R$0 de crédito na Stripe): a troca existe e está paga
        stripeState = { ...stripeState, price: "price_ent", invoice: paidUpdate() }
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "enterprise")
        assert.equal(db.credits, 5000, "teto do ciclo já cobria o Enterprise")
        assert.equal(ledger.length, 0)
    })

    it("downgrade sem teto gravado também guarda o plano maior (sem brecha antes do 1º upgrade)", async () => {
        reset({ planTier: "enterprise", credits: 5000 }, { price: "price_pro" })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.cycleMaxTier, 3)
        stripeState = { ...stripeState, price: "price_ent", invoice: paidUpdate() }
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.credits, 5000)
    })

    it("evento antigo não regride o plano nem credita: vale o estado atual da Stripe", async () => {
        stripeState = { ...stripeState, price: "price_ent", invoice: paidUpdate() }
        await stripeService.handleSubscriptionUpdated(snapshot())
        const credits = db.credits
        // chega atrasado um evento cujo snapshot ainda era Professional; a Stripe segue Enterprise
        const stale = { id: "sub_1", items: { data: [{ price: { id: "price_pro" } }] } } as never
        await stripeService.handleSubscriptionUpdated(stale)
        assert.equal(db.planTier, "enterprise")
        assert.equal(db.credits, credits)
        assert.equal(ledger.length, 1)
    })

    it("past_due/incomplete não promove plano nem credita; só status e fim do ciclo", async () => {
        for (const status of ["past_due", "incomplete"]) {
            reset({}, { price: "price_ent", status, invoice: paidUpdate() })
            await stripeService.handleSubscriptionUpdated(snapshot())
            assert.equal(db.planTier, "professional")
            assert.equal(db.credits, 180)
            assert.equal(db.subscriptionStatus, status)
            assert.equal(ledger.length, 0)
        }
    })

    it("troca ainda não paga (fatura aberta) não promove nem credita", async () => {
        reset({}, { price: "price_ent", invoice: { ...paidUpdate()!, status: "open" } })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(db.credits, 180)
    })

    it("upgrade feito no portal sem fatura imediata (só proration futura) não credita", async () => {
        reset({}, { price: "price_ent", invoice: { ...paidUpdate()!, billing_reason: "subscription_cycle" } })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(db.credits, 180)
    })

    it("fatura paga de OUTRA troca (outro plano, mesmo ciclo) não autoriza o upgrade nem infla a proporção", async () => {
        // dia 2: Starter→Professional gerou uma fatura paga (linha do Professional);
        // dia 25: Enterprise pelo portal, sem fatura imediata: latest_invoice segue sendo a do dia 2
        reset({}, { price: "price_ent", invoice: paidUpdate(START + 2 * 86_400, "price_pro", "in_day2") })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(db.credits, 180)
        assert.equal(ledger.length, 0)
    })

    it("fatura de ciclo anterior não autoriza upgrade", async () => {
        reset({}, { price: "price_ent", invoice: paidUpdate(START - 86_400, "price_ent", "in_old_cycle") })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(db.credits, 180)
    })

    it("linha do plano novo com valor negativo não autoriza", async () => {
        reset({}, { price: "price_ent", invoice: paidUpdate(HALF, "price_ent", "in_neg", -5) })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.planTier, "professional")
        assert.equal(ledger.length, 0)
    })

    it("a mesma fatura nunca autoriza dois upgrades", async () => {
        reset({}, { price: "price_ent", invoice: paidUpdate() })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(ledger.length, 1)
        assert.equal(ledger[0]?.idempotencyKey, "plan-upgrade:in_upgrade")
        // mesmo que o teto se perdesse e o plano voltasse, a fatura já usada não credita outra vez
        Object.assign(db, { planTier: "professional", cycleMaxTier: 0, cycleMaxTierEnd: null })
        const credits = db.credits
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.credits, credits)
        assert.equal(ledger.length, 1)
        assert.equal(db.planTier, "professional")
    })

    it("invoice.paid da fatura de troca ressincroniza (promove depois de paga) sem tratar como renovação", async () => {
        reset({}, { price: "price_ent", invoice: paidUpdate() })
        await stripeService.handleInvoicePaid({ id: "in_1", billing_reason: "subscription_update", parent: { subscription_details: { subscription: "sub_1" } } } as never)
        assert.equal(db.planTier, "enterprise")
        assert.equal(db.credits, 180 + 1750, "soma proporcional; não zera para o total do plano")
    })
})

describe("renovação zera o teto", () => {
    it("invoice.paid de ciclo redefine o teto e o saldo; um upgrade no ciclo seguinte credita de novo", async () => {
        reset({ planTier: "professional", credits: 4000, cycleMaxTier: 3, cycleMaxTierEnd: new Date(END * 1000) })
        const NEXT_END = END + 30 * 86_400
        const renewalLine = { pricing: { price_details: { price: "price_pro" } } }
        Object.assign(stripe.subscriptions, {
            retrieve: async () => ({ ...stripeSub(), items: { data: [{ id: "si_1", price: { id: "price_pro" }, current_period_start: END, current_period_end: NEXT_END }] } }),
        })
        await stripeService.handleInvoicePaid({
            id: "in_renov", billing_reason: "subscription_cycle", lines: { data: [renewalLine] },
            parent: { subscription_details: { subscription: "sub_1" } },
        } as never)
        assert.equal(db.credits, PRO.credits)
        assert.equal(db.cycleMaxTier, PRO.tier)
        assert.equal(db.cycleMaxTierEnd?.getTime(), NEXT_END * 1000)

        // no ciclo novo, subir para o Enterprise volta a creditar (a metade do ciclo = 1750)
        Object.assign(stripe.subscriptions, {
            retrieve: async () => ({
                ...stripeSub(), latest_invoice: paidUpdate(END + 15 * 86_400),
                items: { data: [{ id: "si_1", price: { id: "price_ent" }, current_period_start: END, current_period_end: NEXT_END }] },
            }),
        })
        await stripeService.handleSubscriptionUpdated(snapshot())
        assert.equal(db.credits, PRO.credits + 1750)
    })
})
