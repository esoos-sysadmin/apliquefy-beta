import { prisma } from "@repo/database"

/** Fonte única do "tem plano": mesmo critério do checkout, do upgrade e da cobrança de créditos. */
export const hasActivePlan = (status: string | null | undefined) => status === "active"

/** Cria a linha em `users` se não existir (o webhook do Clerk pode não ter chegado). Idempotente e à prova de corrida. */
export async function ensureUser(id: string, email: string) {
    try {
        await prisma.user.upsert({
            where: { id },
            update: {},
            // gatewayCustomerId fica null (é @unique: "" colidiria no 2º usuário); o Stripe preenche ao criar o customer
            create: { id, email, credits: 0, subscriptionStatus: "pending" },
        })
    } catch (error) {
        // P2002 com a linha já existente = outro request criou ao mesmo tempo. Sem linha, é e-mail duplicado de outro id: erro real.
        if ((error as { code?: string })?.code !== "P2002" || !(await prisma.user.findUnique({ where: { id } }))) throw error
    }
}

// ponytail: cache só de quem está ativo (evita 1 query por request); cancelamento vale em até 30 s.
const CACHE_MS = 30_000
const activeCache = new Map<string, number>()
export const resetAccessCache = () => activeCache.clear()

/** Garante o usuário no banco e diz se tem plano ativo. `loadEmail` só roda se a linha não existir. */
export async function userHasActivePlan(userId: string, loadEmail: () => Promise<string | undefined>) {
    if ((activeCache.get(userId) ?? 0) > Date.now()) return true

    let user = await prisma.user.findUnique({ where: { id: userId }, select: { subscriptionStatus: true } })
    if (!user) {
        try {
            const email = await loadEmail()
            if (!email) return false
            await ensureUser(userId, email)
            user = await prisma.user.findUnique({ where: { id: userId }, select: { subscriptionStatus: true } })
        } catch (error) {
            // ex.: e-mail já existe com outro id (conta recriada no Clerk). Falha fechado, mas não derruba /conta e afins.
            console.error("Paywall: não foi possível criar o usuário", userId, error)
            return false
        }
    }

    const active = hasActivePlan(user?.subscriptionStatus)
    if (active) {
        const now = Date.now()
        for (const [id, until] of activeCache) if (until <= now) activeCache.delete(id)
        activeCache.set(userId, now + CACHE_MS)
    }
    return active
}

// Rotas liberadas SEM plano (a pessoa está logada, mas ainda não assinou ou precisa regularizar).
// Públicas de verdade (login, /planos, webhooks, /api/internal…) já saem antes, em proxy.ts.
const FREE_PAGES = [/^\/conta(\/|$)/, /^\/assinatura(\/|$)/] // conta: sair/trocar; assinatura: portal p/ past_due
const FREE_API = [/^\/api\/stripe(\/|$)/, /^\/api\/lp(\/|$)/, /^\/api\/credits\/(balance|history)$/]

export type PaywallDecision = "allow" | "redirect" | "deny"

/** Puro: o que fazer com uma rota de quem está logado. */
export function paywallDecision(pathname: string, active: boolean): PaywallDecision {
    if (active) return "allow"
    const isApi = pathname.startsWith("/api/")
    if ((isApi ? FREE_API : FREE_PAGES).some((r) => r.test(pathname))) return "allow"
    return isApi ? "deny" : "redirect"
}

export const SUBSCRIPTION_REQUIRED = { message: "Assinatura necessária. Escolha um plano para continuar.", code: "SUBSCRIPTION_REQUIRED" }
