"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, ArrowRight, Check, Clock, ExternalLink, RotateCcw, ShieldCheck, Sparkles, XCircle } from "lucide-react"
import { useCredits } from "../../hooks/use-credits"
import { useSubscription } from "../../hooks/use-subscription"
import { useActionLock } from "../../hooks/use-action-lock"
import {
    CREDIT_PACKAGES,
    PLANS,
    formatBRL,
    getNextPlan,
    getPlanBySlug,
    type Plan,
} from "../../lib/constants/plans"
import { CreditPackageCard, packageHighlights } from "../../components/molecules/CreditPackageCard"
import { UpgradeConfirmDialog } from "../../components/organisms/UpgradeConfirmDialog"

const card = "rounded-2xl border border-line bg-surface p-5 sm:p-6"
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
const perCredit = (plan: Plan) => formatBRL(plan.priceInCents / plan.credits)

type Level = "ok" | "low" | "blocked"
const LEVEL = {
    ok: { label: "Em dia", chip: "bg-emerald-500/10 text-emerald-300", bar: "bg-emerald-500" },
    low: { label: "Acabando", chip: "bg-amber-500/10 text-amber-300", bar: "bg-amber-500" },
    blocked: { label: "Acabaram", chip: "bg-rose-500/10 text-rose-300", bar: "bg-rose-500" },
} as const

export default function AssinaturaPage() {
    const { balance, isLoading } = useCredits()
    const { subscribeToPlan, purchaseCreditPackage, openBillingPortal } = useSubscription()
    const { busy, activeKey, run } = useActionLock()
    const [upgradeTo, setUpgradeTo] = useState<Plan | null>(null)
    // /api/stripe redireciona para ?portal=error quando não abre o portal.
    // window em vez de useSearchParams: este não exige Suspense na página.
    const [portalError, setPortalError] = useState(false)
    useEffect(() => {
        setPortalError(new URLSearchParams(window.location.search).get("portal") === "error")
    }, [])

    const credits = balance?.balance ?? 0
    const status = balance?.subscriptionStatus
    const hasActivePlan = status === "active"
    const plan = balance?.plan ? getPlanBySlug(balance.plan) : null
    // plano preenchido mas assinatura não ativa (past_due/canceled…): só o portal, nunca novo checkout
    const needsPortal = !!plan && !hasActivePlan
    // upgrade (oferta, diferença e confirmação) só para assinatura ativa
    const nextPlan = plan && hasActivePlan ? getNextPlan(plan.slug) : null
    const periodEnd = balance?.currentPeriodEnd ? new Date(balance.currentPeriodEnd) : null
    const periodEndLabel = periodEnd?.toLocaleDateString("pt-BR") ?? null
    const daysLeft = periodEnd ? Math.max(0, Math.ceil((periodEnd.getTime() - Date.now()) / 86_400_000)) : null

    const level: Level = credits <= 0 ? "blocked" : credits <= 50 ? "low" : "ok"
    // o plano dá `credits` por mês; saldo maior (pacotes avulsos) só enche a barra
    const pct = plan ? Math.min(100, Math.round((Math.max(credits, 0) / plan.credits) * 100)) : null

    const { best, savings } = packageHighlights(CREDIT_PACKAGES)
    const bestPlan = PLANS.reduce((a, b) => (b.priceInCents / b.credits < a.priceInCents / a.credits ? b : a))
    const multiple = Math.round(best.priceInCents / best.credits / (bestPlan.priceInCents / bestPlan.credits))

    function pickPlan(target: Plan) {
        if (needsPortal) return openBillingPortal()
        // ativo confirma o upgrade; sem plano nenhum vai direto ao checkout (mesmo fluxo de hoje)
        if (plan) setUpgradeTo(target)
        else void run(target.slug, () => subscribeToPlan(target.slug))
    }

    return (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 text-fg sm:gap-8">
            <header className="border-b border-line pb-4 sm:pb-6">
                <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Plano e créditos</h1>
                <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
                    Créditos pagam as candidaturas enviadas. Falhou? O crédito volta.
                </p>
            </header>

            {/* Saldo + plano */}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
                <div className={card}>
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-sm text-muted">Seus créditos</p>
                            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                                <span className="text-4xl font-bold tracking-tight sm:text-5xl">
                                    {isLoading ? "—" : credits.toLocaleString("pt-BR")}
                                </span>
                                {plan && <span className="text-sm text-muted">de {plan.credits.toLocaleString("pt-BR")} do mês</span>}
                            </p>
                        </div>
                        {!isLoading && (
                            <span className={`inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${LEVEL[level].chip}`}>
                                {LEVEL[level].label}
                            </span>
                        )}
                    </div>

                    {pct !== null && !isLoading && (
                        <div
                            role="img"
                            aria-label={`${credits} de ${plan?.credits} créditos`}
                            className="mt-4 h-2.5 overflow-hidden rounded-full bg-overlay"
                        >
                            <div className={`h-full origin-left animate-grow-x rounded-full transition-[width,background-color] duration-slow ease-motion ${LEVEL[level].bar}`} style={{ width: `${pct}%` }} />
                        </div>
                    )}

                    {level === "blocked" && !isLoading && (
                        <p className="mt-4 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                            Seus créditos acabaram. Compre um pacote avulso ou suba de plano para continuar enviando.
                        </p>
                    )}

                    {hasActivePlan && periodEndLabel && (
                        <p className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm text-muted">
                            <Clock size={15} className="shrink-0" />
                            Créditos novos em <span className="font-semibold text-fg">{periodEndLabel}</span>
                            {daysLeft !== null && <span>({daysLeft} {daysLeft === 1 ? "dia" : "dias"})</span>}
                        </p>
                    )}
                </div>

                <div className={`${card} flex flex-col`}>
                    <p className="text-sm text-muted">Seu plano</p>
                    {plan ? (
                        <>
                            <div className="mt-1 flex flex-wrap items-center gap-2.5">
                                <h2 className="text-2xl font-bold">{plan.name}</h2>
                                {status === "active" && (
                                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-300">
                                        <Check size={12} strokeWidth={3} />
                                        Ativa
                                    </span>
                                )}
                                {status === "canceled" && (
                                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-300">
                                        <XCircle size={12} />
                                        Cancelada
                                    </span>
                                )}
                                {status === "past_due" && (
                                    <span className="inline-flex h-6 items-center rounded-full bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-300">Pagamento pendente</span>
                                )}
                            </div>
                            <p className="mt-1 text-sm text-muted">
                                {formatBRL(plan.priceInCents)} por mês
                                {status === "active" && periodEndLabel && <> · renova em {periodEndLabel}</>}
                                {status === "canceled" && periodEndLabel && <> · cancela em {periodEndLabel}</>}
                            </p>
                        </>
                    ) : (
                        <p className="mt-1 text-base font-semibold text-fg">Sem plano ativo</p>
                    )}
                    {plan ? (
                        <button
                            type="button"
                            onClick={openBillingPortal}
                            className={`mt-auto inline-flex min-h-11 items-center gap-2 pt-4 text-left text-sm font-semibold text-accent-text transition hover:text-accent-hover ${focus}`}
                        >
                            {needsPortal ? "Regularizar no portal" : "Cartão, notas fiscais e cancelamento"}
                            <ExternalLink size={14} />
                        </button>
                    ) : (
                        <p className="mt-auto pt-4 text-sm text-muted">Escolha um plano abaixo para receber créditos todo mês.</p>
                    )}
                </div>
            </div>

            {portalError && (
                <div role="alert" className="flex animate-fade-in flex-col gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-center gap-2">
                        <AlertTriangle size={16} className="shrink-0" />
                        Não conseguimos abrir o portal de pagamento. Tente de novo.
                    </p>
                    <button
                        type="button"
                        onClick={openBillingPortal}
                        className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover ${focus}`}
                    >
                        <ExternalLink size={15} />
                        Tentar de novo
                    </button>
                </div>
            )}

            {needsPortal && (
                <section aria-label="Assinatura precisa de atenção" role="alert" className="animate-fade-in rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:p-6">
                    <p className="flex items-center gap-2 text-base font-semibold text-amber-200">
                        <AlertTriangle size={18} />
                        {status === "past_due" ? "Pagamento pendente" : status === "canceled" ? "Assinatura cancelada" : "Assinatura sem atividade"}
                    </p>
                    <p className="mt-2 max-w-2xl text-sm text-amber-100">
                        {status === "past_due"
                            ? "Não conseguimos cobrar sua assinatura. Atualize o pagamento no portal para voltar a receber créditos."
                            : "Sua assinatura não está ativa. Reative ou ajuste o plano no portal."}
                    </p>
                    <button
                        type="button"
                        onClick={openBillingPortal}
                        className={`mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover ${focus}`}
                    >
                        <ExternalLink size={15} />
                        Abrir portal
                    </button>
                </section>
            )}

            {/* Oferta de upgrade */}
            {plan && nextPlan && hasActivePlan && (
                <section aria-label="Oferta de upgrade" className="animate-slide-up rounded-2xl border border-accent/30 bg-accent-soft p-5 sm:p-6">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-accent-text">
                        <Sparkles size={15} />
                        Oferta de upgrade
                    </p>
                    <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                        {level === "blocked"
                            ? "Seus créditos acabaram"
                            : level === "low"
                              ? "Seus créditos estão acabando"
                              : `Mais créditos por mês com o ${nextPlan.name}`}
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm text-fg sm:text-base">
                        Suba para o <strong>{nextPlan.name}</strong> e pague só o valor proporcional ao que falta no ciclo atual.
                    </p>
                    <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-3xl font-bold tracking-tight sm:text-4xl">{formatBRL(nextPlan.priceInCents - plan.priceInCents)}</span>
                        <span className="text-sm text-muted">a mais por mês</span>
                        <span className="text-sm text-muted">· {formatBRL(nextPlan.priceInCents)}/mês no total</span>
                    </p>
                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                        <button
                            type="button"
                            onClick={() => pickPlan(nextPlan)}
                            className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-base font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover ${focus}`}
                        >
                            Ver upgrade
                            <ArrowRight size={16} />
                        </button>
                        <a
                            href="#pacotes"
                            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-accent-text transition hover:text-accent-hover ${focus}`}
                        >
                            Prefiro só um pacote
                        </a>
                    </div>
                </section>
            )}

            {/* Planos */}
            <div>
                <h2 className="text-xl font-bold">Planos</h2>
                <p className="mt-1 text-sm text-muted">Quanto maior o plano, mais barato cada crédito.</p>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                    {PLANS.map((p) => {
                        const isCurrent = plan?.slug === p.slug
                        const isBest = p.slug === bestPlan.slug
                        const isUpgrade = !!plan && p.tier > plan.tier
                        const isDowngrade = !!plan && p.tier < plan.tier
                        return (
                            <div
                                key={p.slug}
                                className={`flex flex-col rounded-2xl border-2 bg-surface p-5 sm:p-6 ${isCurrent ? "border-accent ring-4 ring-accent-soft" : "border-line"}`}
                            >
                                <div className="flex min-h-6 items-center gap-2">
                                    {isCurrent && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-white"><Check size={12} strokeWidth={3} />Seu plano</span>}
                                    {isBest && !isCurrent && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-300"><Sparkles size={12} />Melhor custo por crédito</span>}
                                </div>
                                <h3 className="mt-2 text-xl font-bold">{p.name}</h3>
                                <p className="mt-1 flex items-baseline gap-1">
                                    <span className="text-3xl font-bold tracking-tight">{formatBRL(p.priceInCents)}</span>
                                    <span className="text-sm text-muted">/mês</span>
                                </p>
                                <ul className="mt-4 flex flex-1 flex-col gap-2 text-sm">
                                    <li className="flex items-start gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-400" />{p.credits.toLocaleString("pt-BR")} créditos por mês</li>
                                    <li className="flex items-start gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-400" />{perCredit(p)} por crédito</li>
                                </ul>
                                <div className="mt-5">
                                    {isCurrent ? (
                                        <button type="button" disabled aria-disabled="true" className="inline-flex h-11 w-full cursor-not-allowed items-center justify-center rounded-xl border border-line-strong text-sm font-semibold text-muted">
                                            Plano atual
                                        </button>
                                    ) : needsPortal || (isDowngrade && hasActivePlan) ? (
                                        <button type="button" onClick={openBillingPortal} className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line-strong text-sm font-semibold text-fg transition hover:border-accent/50 hover:bg-raised ${focus}`}>
                                            {needsPortal ? "Regularizar no portal" : "Mudar pelo portal"}
                                            <ExternalLink size={14} />
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => pickPlan(p)}
                                            disabled={busy}
                                            aria-busy={activeKey === p.slug}
                                            className={`inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${focus} ${
                                                isUpgrade || !plan
                                                    ? "bg-accent text-white hover:bg-accent-hover"
                                                    : "border border-line-strong text-fg hover:border-accent/50 hover:bg-raised"
                                            }`}
                                        >
                                            {activeKey === p.slug ? "Abrindo pagamento..." : isUpgrade && plan ? `Upgrade · +${formatBRL(p.priceInCents - plan.priceInCents)}` : `Assinar o ${p.name}`}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Pacotes avulsos */}
            <div id="pacotes" className="scroll-mt-20">
                <h2 className="text-xl font-bold">Só precisa de um empurrão?</h2>
                <p className="mt-1 text-sm text-muted">Pacotes avulsos entram na hora e não mudam o seu plano.</p>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                    {CREDIT_PACKAGES.map((pkg) => (
                        <CreditPackageCard
                            key={pkg.slug}
                            pkg={pkg}
                            best={pkg.slug === best.slug}
                            savings={pkg.slug === best.slug ? savings : undefined}
                            onBuy={(slug) => void run(slug, () => purchaseCreditPackage(slug))}
                            disabled={busy}
                            loading={activeKey === pkg.slug}
                        />
                    ))}
                </div>
                {multiple > 1 && (
                    <p role="note" className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-sunken px-4 py-3 text-sm text-muted">
                        <Sparkles size={16} className="mt-0.5 shrink-0 text-accent-text" />
                        <span>
                            <strong className="text-fg">Compare antes:</strong> no pacote de {best.credits}, cada crédito sai {formatBRL(best.priceInCents / best.credits)}. No {bestPlan.name}, sai {perCredit(bestPlan)}, ou seja, {multiple} vezes mais barato.
                        </span>
                    </p>
                )}
            </div>

            <div className="grid gap-3 border-t border-line pt-5 text-sm text-muted sm:grid-cols-3">
                <p className="flex items-center gap-2"><ShieldCheck size={16} className="shrink-0 text-emerald-400" />Pagamento seguro via Stripe</p>
                <p className="flex items-center gap-2"><RotateCcw size={16} className="shrink-0 text-emerald-400" />Falhou? O crédito volta</p>
                <p className="flex items-center gap-2"><XCircle size={16} className="shrink-0 text-emerald-400" />Cancele quando quiser</p>
            </div>

            {upgradeTo && plan && hasActivePlan && (
                <UpgradeConfirmDialog currentPlanSlug={plan.slug} targetPlan={upgradeTo} onClose={() => setUpgradeTo(null)} onUpgraded={() => setUpgradeTo(null)} />
            )}
        </section>
    )
}
