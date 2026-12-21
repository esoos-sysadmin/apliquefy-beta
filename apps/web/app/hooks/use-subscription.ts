"use client"

import { useAuth } from "@clerk/nextjs"
import { ApiError, createApiClient } from "../lib/api-client"
import { getClerkToken } from "../lib/auth/client/clerk"
import { createCheckoutSession, getUpgradePreview, upgradePlan, type UpgradePreview } from "../client/stripe.service"
import { handleClientError } from "../lib/handle-client-error"
import { toast } from "../lib/toast"
import { useCredits } from "./use-credits"

export function useSubscription() {
    const { getToken } = useAuth()
    const { balance, refetch } = useCredits()

    async function withClient<T>(callback: (api: ReturnType<typeof createApiClient>) => Promise<T>) {
        const token = await getClerkToken(getToken)

        if (!token) {
            throw new Error("Missing token")
        }

        return callback(createApiClient({ token }))
    }

    // Devolvem true quando o redirect para o Stripe começou (quem chama mantém o botão travado)
    // e false em erro (o toast já foi exibido).
    async function subscribeToPlan(planSlug: string) {
        try {
            const result = await withClient((api) => createCheckoutSession(api, { planSlug }))

            if (result.url) {
                window.location.href = result.url
                return true
            }
        } catch (error) {
            handleClientError(error, "Erro ao iniciar checkout. Tente novamente.")
        }
        return false
    }

    async function purchaseCreditPackage(packageSlug: string) {
        try {
            const result = await withClient((api) => createCheckoutSession(api, { packageSlug }))

            if (result.url) {
                window.location.href = result.url
                return true
            }
        } catch (error) {
            handleClientError(error, "Erro ao iniciar checkout. Tente novamente.")
        }
        return false
    }

    /** Upgrade de quem tem assinatura ativa (troca o plano atual, sem checkout novo). Devolve true se concluiu. */
    async function upgradeToPlan(planSlug: string) {
        try {
            const result = await withClient((api) => upgradePlan(api, planSlug))
            await refetch()
            toast.success(
                result.creditsAdded > 0
                    ? `Upgrade concluído! +${result.creditsAdded.toLocaleString("pt-BR")} créditos adicionados.`
                    : "Upgrade concluído!"
            )
            return true
        } catch (error) {
            // a mensagem do servidor é específica (pagamento recusado, plano inválido…)
            if (error instanceof ApiError && error.message) toast.error(error.message)
            else handleClientError(error, "Não foi possível concluir o upgrade. Tente novamente.")
            return false
        }
    }

    /** Valor proporcional real cobrado hoje; null se a prévia falhar (a UI cai na diferença de preço). */
    async function previewUpgrade(planSlug: string): Promise<UpgradePreview | null> {
        try {
            return await withClient((api) => getUpgradePreview(api, planSlug))
        } catch {
            return null
        }
    }

    function openBillingPortal() {
        window.location.href = "/api/stripe"
    }

    return {
        balance,
        subscribeToPlan,
        purchaseCreditPackage,
        upgradeToPlan,
        previewUpgrade,
        openBillingPortal,
        refetch,
    }
}
