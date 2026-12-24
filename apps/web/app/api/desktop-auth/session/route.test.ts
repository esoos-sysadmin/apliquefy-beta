/**
 * npx tsx --test app/api/desktop-auth/session/route.test.ts
 *
 * O desktop troca o login por um JWT aqui (rota pública no proxy): sem plano ativo → 402, sem emitir token.
 */
import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:1/mock"

/* eslint-disable @typescript-eslint/no-require-imports */
const clerkPath = require.resolve("../../../lib/auth/server/clerk")
let tokenRequests = 0
// o módulo real chama o Clerk (precisa de request do Next): troca por um falso antes de carregar a rota
require.cache[clerkPath] = {
    id: clerkPath, filename: clerkPath, loaded: true, children: [], paths: [],
    exports: {
        getAuthSession: async () => ({ userId: "u1" }),
        getCurrentSessionUser: async () => ({ primaryEmailAddress: { emailAddress: "a@b.c" }, emailAddresses: [], firstName: "A", lastName: null, username: null }),
        getDesktopSessionToken: async () => { tokenRequests++; return { tokenTemplate: "t", token: "jwt" } },
    },
} as unknown as NodeJS.Module
const { GET } = require("./route") as typeof import("./route")
const { prisma } = require("@repo/database") as typeof import("@repo/database")
const { resetAccessCache } = require("../../../../backend/modules/access/access") as typeof import("../../../../backend/modules/access/access")

let status: string | null
beforeEach(() => {
    tokenRequests = 0
    resetAccessCache()
    Object.assign(prisma.user, { findUnique: async () => ({ subscriptionStatus: status }) })
})

describe("GET /api/desktop-auth/session", () => {
    it("sem plano ativo: 402 SUBSCRIPTION_REQUIRED e nenhum JWT emitido", async () => {
        for (status of ["pending", "canceled", "past_due", null]) {
            const res = await GET()
            assert.equal(res.status, 402)
            assert.equal((await res.json()).code, "SUBSCRIPTION_REQUIRED")
        }
        assert.equal(tokenRequests, 0)
    })
    it("com plano ativo: devolve o token", async () => {
        status = "active"
        const res = await GET()
        assert.equal(res.status, 200)
        assert.equal((await res.json()).token, "jwt")
    })
})
