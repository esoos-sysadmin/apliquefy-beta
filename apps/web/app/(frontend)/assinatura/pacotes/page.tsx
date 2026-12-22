"use client"

import Link from "next/link"
import { ArrowLeft, Sparkles } from "lucide-react"
import { CREDIT_PACKAGES } from "../../../lib/constants/plans"
import { useSubscription } from "../../../hooks/use-subscription"
import { useCredits } from "../../../hooks/use-credits"
import { useActionLock } from "../../../hooks/use-action-lock"
import { CreditPackageCard, packageHighlights } from "../../../components/molecules/CreditPackageCard"

export default function PacotesPage() {
    const { purchaseCreditPackage } = useSubscription()
    const { balance } = useCredits()
    const { busy, activeKey, run } = useActionLock()

    const isBlocked = (balance?.balance ?? 0) <= 0
    const { best, savings } = packageHighlights(CREDIT_PACKAGES)

    return (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-5 text-fg sm:gap-6">
            <Link
                href="/assinatura"
                className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-muted transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
                <ArrowLeft size={14} />
                Voltar para Plano e créditos
            </Link>

            <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Créditos avulsos</h1>
                <p className="mt-1 max-w-2xl text-sm text-muted">
                    Compre pacotes de créditos extras para continuar enviando currículos. Créditos avulsos expiram no fim do ciclo atual.
                </p>
            </div>

            {isBlocked && (
                <p className="flex animate-fade-in items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                    <Sparkles size={14} className="shrink-0" />
                    Seus créditos acabaram. Escolha um pacote para continuar.
                </p>
            )}

            <div className="grid gap-4 md:grid-cols-3">
                {CREDIT_PACKAGES.map((pkg, index) => (
                    <CreditPackageCard
                        key={pkg.slug}
                        index={index}
                        pkg={pkg}
                        best={pkg.slug === best.slug}
                        savings={pkg.slug === best.slug ? savings : undefined}
                        onBuy={(slug) => void run(slug, () => purchaseCreditPackage(slug))}
                        disabled={busy}
                        loading={activeKey === pkg.slug}
                    />
                ))}
            </div>
        </section>
    )
}
