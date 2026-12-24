/**
 * npx tsx --test backend/modules/stripe/pacote.test.ts
 *
 * Crédito avulso só para assinatura ativa (sem plano seriam créditos inúteis). Stripe e banco mockados.
 */
import assert from "node:assert/strict"
import { describe, it } from "node:test"

process.env.STRIPE_SECRET_KEY = "sk_test_mock"
process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:1/mock"
process.env.STRIPE_PRICE_PACK_50 = "price_pack_50"

/* eslint-disable @typescript-eslint/no-require-imports */
const { stripeService } = require("./stripe.service") as typeof import("./stripe.service")
const { stripe } = require("../../../app/lib/stripe") as typeof import("../../../app/lib/stripe")
const { prisma } = require("@repo/database") as typeof import("@repo/database")

function setup(status: string | null | "ausente") {
    let sessions = 0
    Object.assign(prisma.user, {
        findUnique: async () => (status === "ausente" ? null : { id: "u1", subscriptionStatus: status, gatewayCustomerId: "cus_1" }),
    })
    Object.assign(stripe.checkout.sessions, { create: async () => { sessions++; return { url: "https://stripe.test/pay" } } })
    return () => sessions
}

describe("createCreditPackageCheckout", () => {
    it("bloqueia quem não tem assinatura ativa (null, pending, past_due, canceled, sem linha)", async () => {
        for (const status of [null, "pending", "past_due", "canceled", "ausente"]) {
            const sessions = setup(status)
            const r = await stripeService.createCreditPackageCheckout("u1", "a@b.c", "pack_50")
            assert.deepEqual(r.success === false && r.code, "FORBIDDEN", String(status))
            assert.equal(sessions(), 0, `${status} não cria checkout`)
        }
    })
    it("assinatura ativa compra", async () => {
        const sessions = setup("active")
        const r = await stripeService.createCreditPackageCheckout("u1", "a@b.c", "pack_50")
        assert.equal(r.success && r.data.url, "https://stripe.test/pay")
        assert.equal(sessions(), 1)
    })
})
