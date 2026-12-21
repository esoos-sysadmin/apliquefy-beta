import { ApiClient } from "../lib/api-client"

export async function createCheckoutSession(
    api: ApiClient,
    body: { planSlug?: string; packageSlug?: string }
): Promise<{ url: string }> {
    const response = await api.post<{ data: { url: string } }>("/stripe/checkout", body)
    return response.data
}

export async function createPortalSession(api: ApiClient): Promise<{ url: string }> {
    return api.get<{ url: string }>("/stripe")
}

export interface UpgradePreview {
    amountDueInCents: number
    currency: string
    creditsToAdd: number
}

export async function upgradePlan(api: ApiClient, planSlug: string): Promise<{ planSlug: string; creditsAdded: number }> {
    const response = await api.post<{ data: { planSlug: string; creditsAdded: number } }>("/stripe/upgrade", { planSlug })
    return response.data
}

export async function getUpgradePreview(api: ApiClient, planSlug: string): Promise<UpgradePreview> {
    const response = await api.get<{ data: UpgradePreview }>(`/stripe/upgrade/preview?planSlug=${encodeURIComponent(planSlug)}`)
    return response.data
}
