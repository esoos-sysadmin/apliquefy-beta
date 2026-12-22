"use client"

import { Check, Package } from "lucide-react"
import { formatBRL, type CreditPackage } from "../../lib/constants/plans"

/** Pacote avulso: `best` marca o menor preço por crédito; `savings` é o texto "X% mais barato…". */
export function CreditPackageCard({
    pkg,
    best = false,
    savings,
    onBuy,
    disabled = false,
    loading = false,
    index = 0,
}: {
    pkg: CreditPackage
    best?: boolean
    savings?: string
    onBuy: (slug: string) => void
    /** alguma compra em andamento na página: trava todos os botões */
    disabled?: boolean
    /** esta é a compra em andamento */
    loading?: boolean
    /** posição na grade: escalona a entrada */
    index?: number
}) {
    return (
        <div
            style={{ "--i": index } as React.CSSProperties}
            className={`flex animate-slide-up flex-col rounded-2xl border-2 bg-surface p-5 transition-colors duration-base ease-motion sm:p-6 ${
                best ? "border-accent ring-4 ring-accent-soft" : "border-line hover:border-line-strong"
            }`}
        >
            <div className="flex items-center justify-between gap-2">
                <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                    <Package size={20} />
                </span>
                {best && (
                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-white">
                        <Check size={12} strokeWidth={3} />
                        Melhor preço
                    </span>
                )}
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-fg">{pkg.credits.toLocaleString("pt-BR")}</p>
            <p className="text-sm text-muted">créditos</p>
            <p className="mt-3 text-2xl font-bold text-fg">{formatBRL(pkg.priceInCents)}</p>
            <p className="mt-1 text-xs text-muted">{formatBRL(pkg.priceInCents / pkg.credits)} por crédito</p>
            {savings && <p className="mt-1 text-xs font-medium text-emerald-300">{savings}</p>}
            <button
                type="button"
                onClick={() => onBuy(pkg.slug)}
                disabled={disabled}
                aria-busy={loading}
                aria-label={`Comprar ${pkg.credits} créditos por ${formatBRL(pkg.priceInCents)}`}
                className={`mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 ${
                    best
                        ? "bg-accent text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] hover:bg-accent-hover"
                        : "border border-line-strong text-fg hover:border-accent/50 hover:bg-raised"
                }`}
            >
                {loading ? "Abrindo pagamento..." : "Comprar"}
            </button>
        </div>
    )
}

/** Pacote com o menor preço por crédito + texto de economia em relação ao mais caro. */
export function packageHighlights(packages: readonly CreditPackage[]) {
    const perCredit = (p: CreditPackage) => p.priceInCents / p.credits
    const best = packages.reduce((a, b) => (perCredit(b) < perCredit(a) ? b : a))
    const worst = packages.reduce((a, b) => (perCredit(b) > perCredit(a) ? b : a))
    const pct = Math.round((1 - perCredit(best) / perCredit(worst)) * 100)
    return { best, worst, savings: pct > 0 ? `${pct}% mais barato que o de ${worst.credits}` : undefined }
}
