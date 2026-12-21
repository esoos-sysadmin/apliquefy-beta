import { PLANS, getPlanBySlug, type Plan } from "../../../app/lib/constants/plans";

export type UpgradeCheck =
    | { ok: true; current: Plan; target: Plan }
    | { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT"; message: string };

/**
 * Regras do upgrade, sem Stripe nem banco: assinatura `active`, plano atual conhecido e
 * plano novo de tier MAIOR. Mesmo plano e downgrade continuam pelo portal.
 */
export function checkUpgrade(input: {
    subscriptionStatus: string | null | undefined;
    currentSlug: string | null | undefined;
    targetSlug: string;
}): UpgradeCheck {
    const target = getPlanBySlug(input.targetSlug);
    if (!target) return { ok: false, code: "NOT_FOUND", message: "Plano não encontrado" };

    if (input.subscriptionStatus !== "active") {
        return { ok: false, code: "FORBIDDEN", message: "O upgrade só está disponível para assinaturas ativas. Regularize sua assinatura pelo portal." };
    }

    const current = input.currentSlug ? getPlanBySlug(input.currentSlug) : null;
    if (!current) return { ok: false, code: "CONFLICT", message: "Não foi possível identificar seu plano atual" };

    if (target.tier <= current.tier) {
        return { ok: false, code: "CONFLICT", message: "Só é possível subir para um plano maior. Para reduzir ou trocar, use o portal." };
    }

    return { ok: true, current, target };
}

/** Código de erro do service → status HTTP (upgrade e prévia). */
export function upgradeErrorStatus(code?: string): number {
    switch (code) {
        case "NOT_FOUND": return 404;
        case "FORBIDDEN": return 403;
        case "CONFLICT": return 409;
        case "PAYMENT_FAILED": return 402;
        case "PREVIEW_UNAVAILABLE":
        case "STRIPE_ERROR": return 502;
        default: return 400;
    }
}

/**
 * Teto do ciclo: maior tier de plano já creditado no ciclo atual. Vale só se foi gravado para o
 * MESMO fim de ciclo; renovação muda o fim e o teto volta ao tier do plano atual (nunca abaixo dele).
 */
export function effectiveCeilingTier(
    user: { cycleMaxTier: number; cycleMaxTierEnd: Date | null },
    currentTier: number,
    periodEnd: Date
): number {
    const sameCycle = !!user.cycleMaxTierEnd && user.cycleMaxTierEnd.getTime() === periodEnd.getTime();
    return Math.max(currentTier, sameCycle ? user.cycleMaxTier : 0);
}

/**
 * Créditos de um upgrade: proporcionais ao tempo que falta no ciclo, como a Stripe cobra:
 *   round((créditos do plano novo − créditos do plano do teto) × tempoRestante / duraçãoDoCiclo), mínimo 0.
 * "Plano do teto" é o maior plano já creditado no ciclo: voltar a um plano já creditado (ex.: downgrade
 * seguido de upgrade) paga/credita 0 de novo. Na renovação o saldo volta ao total do plano.
 */
export function upgradeCredits(input: {
    target: Plan;
    ceilingTier: number;
    atMs: number;
    periodStartMs: number;
    periodEndMs: number;
}): number {
    if (input.target.tier <= input.ceilingTier) return 0;
    const base = PLANS.find((p) => p.tier === input.ceilingTier);
    const duration = input.periodEndMs - input.periodStartMs;
    if (!base || duration <= 0) return 0;
    const remaining = Math.min(Math.max(input.periodEndMs - input.atMs, 0), duration);
    return Math.max(0, Math.round(((input.target.credits - base.credits) * remaining) / duration));
}
