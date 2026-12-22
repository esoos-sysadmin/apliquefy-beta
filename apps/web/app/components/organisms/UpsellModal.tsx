"use client"

import { useEffect, useState } from "react"
import { Check, ExternalLink, Sparkles, Zap } from "lucide-react"
import { CREDIT_PACKAGES, formatBRL, getNextPlan, getPlanBySlug, type CreditPackage } from "../../lib/constants/plans"
import { useSubscription } from "../../hooks/use-subscription"
import { useCredits } from "../../hooks/use-credits"
import { useActionLock } from "../../hooks/use-action-lock"
import { usePresence } from "../../hooks/use-presence"
import { ModalShell } from "../molecules/ModalShell"
import { packageHighlights } from "../molecules/CreditPackageCard"
import { UpgradeConfirmDialog } from "./UpgradeConfirmDialog"

interface UpsellModalProps {
    open: boolean
    currentPlanSlug: string
    onClose: () => void
}

/** "Seus créditos acabaram": oferta de upgrade + um pacote avulso, sem sair da tela. */
export function UpsellModal({ open, currentPlanSlug, onClose }: UpsellModalProps) {
    const { purchaseCreditPackage, openBillingPortal } = useSubscription()
    const { balance } = useCredits()
    const { busy, run } = useActionLock()
    const [confirming, setConfirming] = useState(false)
    const [buying, setBuying] = useState<CreditPackage | null>(null)
    // saída animada: o pai fecha (open=false), a casca toca *-out e só então desmontamos
    const { mounted, closing } = usePresence(open, 280)
    // depois da 1ª troca de tela (principal / pacote / upgrade) o fundo não repete a entrada; só o corpo faz fade
    const [swapped, setSwapped] = useState(false)
    useEffect(() => {
        if (mounted) return
        setConfirming(false)
        setBuying(null)
        setSwapped(false)
    }, [mounted])

    if (!mounted) return null

    const currentPlan = getPlanBySlug(currentPlanSlug)
    const nextPlan = getNextPlan(currentPlanSlug)
    // upgrade só para assinatura ativa; past_due/canceled regulariza no portal (sem novo checkout)
    const isActive = balance?.subscriptionStatus === "active"
    const needsPortal = !!currentPlan && !isActive
    const offer = currentPlan && nextPlan && isActive ? nextPlan : null
    const { best, savings } = packageHighlights(CREDIT_PACKAGES)
    const others = CREDIT_PACKAGES.filter((p) => p.slug !== best.slug)

    if (confirming && offer) {
        return <UpgradeConfirmDialog
                currentPlanSlug={currentPlanSlug}
                targetPlan={offer}
                closing={closing}
                instant={swapped}
                onClose={() => setConfirming(false)}
                onUpgraded={onClose}
            />
    }

    // confirmação antes de ir ao checkout do pacote
    if (buying) {
        return (
            <ModalShell labelledBy="confirmar-pacote-title" onClose={() => !busy && setBuying(null)} closing={closing} instant={swapped}>
                <div key="buying" className={swapped ? "animate-fade-in" : undefined}>
                <h2 id="confirmar-pacote-title" className="pr-10 text-xl font-bold text-fg">
                    Comprar {buying.credits.toLocaleString("pt-BR")} créditos?
                </h2>
                <p className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-bold tracking-tight text-fg">{formatBRL(buying.priceInCents)}</span>
                    <span className="text-sm text-muted">pagamento único · {formatBRL(buying.priceInCents / buying.credits)} por crédito</span>
                </p>
                <p className="mt-3 text-sm text-muted">
                    Créditos avulsos expiram no fim do ciclo atual. Você segue para o pagamento seguro no Stripe.
                </p>
                <div className="mt-6 flex flex-col gap-2.5">
                    <button
                        type="button"
                        onClick={() => run(buying.slug, () => purchaseCreditPackage(buying.slug))}
                        disabled={busy}
                        aria-busy={busy}
                        className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-base font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {busy ? "Abrindo pagamento..." : `Confirmar compra · ${formatBRL(buying.priceInCents)}`}
                    </button>
                    <button
                        type="button"
                        onClick={() => setBuying(null)}
                        disabled={busy}
                        className="inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-muted transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
                    >
                        Voltar
                    </button>
                </div>
                </div>
            </ModalShell>
        )
    }

    return (
        <ModalShell labelledBy="sem-creditos-title" onClose={onClose} closing={closing} instant={swapped}>
            <div key="main" className={swapped ? "animate-fade-in" : undefined}>
            <div className="flex items-center gap-3 pr-10">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-300">
                    <Zap size={20} />
                </span>
                <div className="min-w-0">
                    <h2 id="sem-creditos-title" className="text-xl font-bold text-fg">Seus créditos acabaram</h2>
                    <p className="text-sm text-muted">
                        {currentPlan ? `Plano atual: ${currentPlan.name} (${currentPlan.credits.toLocaleString("pt-BR")} créditos/mês)` : "Você não possui um plano ativo"}
                    </p>
                </div>
            </div>
            <p className="mt-4 text-sm text-muted">Escolha como voltar a enviar candidaturas agora:</p>

            {offer && currentPlan && (
                <div className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft p-4 sm:p-5">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-accent-text">
                        <Sparkles size={15} />
                        Oferta de upgrade
                    </p>
                    <h3 className="mt-1.5 text-lg font-bold text-fg">{offer.name} pagando só a diferença</h3>
                    <p className="mt-1 flex items-baseline gap-2">
                        <span className="text-3xl font-bold tracking-tight text-fg">{formatBRL(offer.priceInCents - currentPlan.priceInCents)}</span>
                        <span className="text-sm text-muted">a mais por mês · {formatBRL(offer.priceInCents)}/mês no total</span>
                    </p>
                    <ul className="mt-3 flex flex-col gap-1.5 text-sm text-fg">
                        {[
                            "Você paga só o valor proporcional ao que falta no ciclo",
                            `${offer.credits.toLocaleString("pt-BR")} créditos por mês`,
                            "Cancele quando quiser",
                        ].map((text) => (
                            <li key={text} className="flex items-start gap-2">
                                <Check size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                                {text}
                            </li>
                        ))}
                    </ul>
                    <button
                        type="button"
                        onClick={() => {
                            setSwapped(true)
                            setConfirming(true)
                        }}
                        className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-base font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                        Fazer upgrade para {offer.name}
                    </button>
                </div>
            )}

            {needsPortal && (
                <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                    <p>Sua assinatura precisa de atenção ({balance?.subscriptionStatus === "past_due" ? "pagamento pendente" : "não está ativa"}). Regularize no portal para voltar a receber créditos.</p>
                    <button
                        type="button"
                        onClick={openBillingPortal}
                        className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                        <ExternalLink size={14} />
                        Abrir portal
                    </button>
                </div>
            )}

            <div className="my-5 flex items-center gap-3 text-xs text-muted" aria-hidden>
                <span className="h-px flex-1 bg-line" />
                {offer ? "ou só um pacote para hoje" : "pacotes avulsos"}
                <span className="h-px flex-1 bg-line" />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-accent p-4 ring-4 ring-accent-soft">
                <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-fg">{best.credits.toLocaleString("pt-BR")} créditos</span>
                        <span className="inline-flex h-6 items-center rounded-full bg-accent px-2.5 text-xs font-semibold text-white">Melhor preço</span>
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                        {formatBRL(best.priceInCents)} · {formatBRL(best.priceInCents / best.credits)} por crédito
                    </p>
                    {savings && <p className="mt-0.5 text-xs font-medium text-emerald-300">{savings}</p>}
                </div>
                <button
                    type="button"
                    onClick={() => {
                        setSwapped(true)
                        setBuying(best)
                    }}
                    aria-label={`Comprar ${best.credits} créditos por ${formatBRL(best.priceInCents)}`}
                    className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                    Comprar
                </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {others.map((pkg) => (
                    <button
                        key={pkg.slug}
                        type="button"
                        onClick={() => {
                            setSwapped(true)
                            setBuying(pkg)
                        }}
                        aria-label={`Comprar ${pkg.credits} créditos por ${formatBRL(pkg.priceInCents)}`}
                        className="inline-flex h-11 items-center justify-center rounded-xl border border-line-strong text-sm font-semibold text-fg transition hover:border-accent/50 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                        {pkg.credits} · {formatBRL(pkg.priceInCents)}
                    </button>
                ))}
            </div>

            <button
                type="button"
                onClick={onClose}
                className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-muted transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
                Agora não
            </button>
            </div>
        </ModalShell>
    )
}
