"use client"

import { useEffect, useState } from "react"
import { useActionLock } from "../../hooks/use-action-lock"
import { ArrowRight, Lock } from "lucide-react"
import { ModalShell } from "../molecules/ModalShell"
import { formatBRL, getPlanBySlug, type Plan } from "../../lib/constants/plans"
import { useSubscription } from "../../hooks/use-subscription"
import type { UpgradePreview } from "../../client/stripe.service"

function PlanSide({ label, plan, highlight = false }: { label: string; plan: Plan | null; highlight?: boolean }) {
    return (
        <div className={`flex flex-col gap-0.5 rounded-xl border p-3.5 ${highlight ? "border-accent bg-accent-soft" : "border-line bg-sunken"}`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</span>
            <span className="text-base font-bold text-fg">{plan?.name ?? "Sem plano"}</span>
            {plan && (
                <span className="text-xs text-muted">
                    {plan.credits.toLocaleString("pt-BR")} créditos/mês · {formatBRL(plan.priceInCents / plan.credits)} cada
                </span>
            )}
        </div>
    )
}

/**
 * Confirmação de upgrade para assinatura ATIVA: troca o plano no próprio servidor (sem novo
 * checkout). Mostra o valor proporcional real calculado pelo Stripe; se a prévia falhar, cai na
 * diferença de preço dos planos com o aviso de que o valor final está na fatura.
 */
export function UpgradeConfirmDialog({
    currentPlanSlug,
    targetPlan,
    onClose,
    onUpgraded,
    closing,
    instant,
}: {
    currentPlanSlug: string
    targetPlan: Plan
    onClose: () => void
    /** chamado quando o upgrade conclui (o diálogo some; saldo e plano já foram revalidados) */
    onUpgraded?: () => void
    /** saída controlada pelo pai (UpsellModal); sem isso a própria casca anima a saída */
    closing?: boolean
    /** veio de outra tela do mesmo fluxo: sem entrada do fundo, só fade do conteúdo */
    instant?: boolean
}) {
    const { upgradeToPlan, previewUpgrade } = useSubscription()
    const { busy: loading, run } = useActionLock()
    const current = getPlanBySlug(currentPlanSlug)
    const diff = current ? targetPlan.priceInCents - current.priceInCents : null

    const [preview, setPreview] = useState<UpgradePreview | null>(null)
    const [previewLoading, setPreviewLoading] = useState(true)
    useEffect(() => {
        let cancelled = false
        previewUpgrade(targetPlan.slug).then((result) => {
            if (cancelled) return
            setPreview(result)
            setPreviewLoading(false)
        })
        return () => {
            cancelled = true
        }
        // previewUpgrade muda de identidade a cada render do hook; a prévia depende só do plano
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [targetPlan.slug])

    const amount = preview ? preview.amountDueInCents : diff
    // créditos proporcionais ao tempo que falta no ciclo (regra do servidor); sem prévia não há número confiável
    const creditsToAdd = preview?.creditsToAdd ?? null
    // trava síncrona: só erro reabilita; sucesso fecha o diálogo
    const confirm = () =>
        run("upgrade", async () => {
            const ok = await upgradeToPlan(targetPlan.slug)
            if (ok) onUpgraded?.()
            return ok
        })

    return (
        <ModalShell labelledBy="upgrade-title" onClose={onClose} preventClose={loading} closing={closing} instant={instant}>
            {(close) => (
            <div className={instant ? "animate-fade-in" : undefined}>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">Upgrade de plano</p>
            <h2 id="upgrade-title" className="mt-1 pr-10 text-xl font-bold text-fg sm:text-2xl">
                {current ? `${current.name} → ${targetPlan.name}` : `Upgrade para o ${targetPlan.name}`}
            </h2>

            <div className="mt-5 grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
                <PlanSide label="Hoje" plan={current} />
                <ArrowRight aria-hidden size={18} className="mx-auto rotate-90 text-muted sm:rotate-0" />
                <PlanSide label="Depois" plan={targetPlan} highlight />
            </div>

            <dl className="mt-5 flex flex-col gap-2 rounded-xl border border-line p-4 text-sm">
                <div className="flex justify-between gap-3">
                    <dt className="text-muted">{targetPlan.name}</dt>
                    <dd className="font-semibold text-fg">{formatBRL(targetPlan.priceInCents)}/mês</dd>
                </div>
                {creditsToAdd !== null && (
                    <div className="flex animate-fade-in justify-between gap-3">
                        <dt className="text-muted">Créditos adicionados agora</dt>
                        <dd className="font-semibold text-fg">+{creditsToAdd.toLocaleString("pt-BR")}</dd>
                    </div>
                )}
                <div className="flex justify-between gap-3 border-t border-line pt-2">
                    <dt className="font-semibold text-fg">{preview ? "Você paga agora" : "Diferença sobre o plano atual"}</dt>
                    <dd className="text-lg font-bold text-fg">{previewLoading ? "Calculando..." : amount !== null ? formatBRL(amount) : "—"}</dd>
                </div>
            </dl>
            <p key={previewLoading ? "loading" : preview ? "preview" : "fallback"} className="mt-3 animate-fade-in text-xs text-muted">
                {preview
                    ? "Valor proporcional ao tempo que falta no ciclo, calculado pelo Stripe e cobrado no cartão cadastrado. Já considera o que você pagou pelo plano atual. Os créditos também são proporcionais ao tempo restante; na renovação o saldo volta ao total do plano."
                    : previewLoading
                      ? "Calculando o valor proporcional..."
                      : "Não conseguimos calcular o valor exato agora. O valor final proporcional aparece na fatura."}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
                <button
                    type="button"
                    onClick={confirm}
                    disabled={loading || previewLoading}
                    aria-busy={loading}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-base font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {loading ? "Fazendo upgrade..." : amount !== null && !previewLoading ? `Confirmar upgrade · ${formatBRL(amount)}` : "Confirmar upgrade"}
                </button>
                <button
                    type="button"
                    onClick={close}
                    disabled={loading}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-muted disabled:opacity-60 transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                    Voltar
                </button>
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
                    <Lock size={12} />
                    Cobrança segura via Stripe. Cancele quando quiser.
                </p>
            </div>
            </div>
            )}
        </ModalShell>
    )
}
