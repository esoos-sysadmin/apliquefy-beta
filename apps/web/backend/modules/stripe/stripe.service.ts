import Stripe from "stripe";
import { prisma } from "@repo/database";
import { stripe } from "../../../app/lib/stripe";
import { ensureUser } from "../access/access";
import {
    getPackageBySlug,
    getPackageStripePriceId,
    getPlanByStripePriceId,
    getPlanBySlug,
    getPlanStripePriceId,
    getUpsellStripePriceId,
    UPSELLS,
    type UpsellSlug,
} from "../../../app/lib/constants/plans";
import { checkUpgrade, effectiveCeilingTier, upgradeCredits } from "./upgrade-rules";
import { sendEmail } from "../../../app/lib/email/client";
import { PurchaseConfirmation } from "../../../app/lib/email/templates/PurchaseConfirmation";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const UPGRADE_LOCK_MS = 2 * 60_000;

/** A Stripe não conhece a assinatura gravada no usuário (apagada ou de outro modo/conta). Não mexemos no banco. */
const isMissingInStripe = (error: unknown) => (error as { code?: string })?.code === "resource_missing";
const SUBSCRIPTION_MISSING = {
    success: false as const,
    message: "Não achamos sua assinatura no Stripe. Assine de novo pelo plano.",
    code: "CONFLICT",
};

export class StripeService {
    /**
     * Creates or retrieves a Stripe customer for a user.
     * Saves the Stripe customer ID to the User record.
     */
    async ensureStripeCustomer(userId: string, email: string): Promise<string> {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) await ensureUser(userId, email); // webhook do Clerk atrasado: sem a linha o update abaixo quebra

        if (user?.gatewayCustomerId) {
            return user.gatewayCustomerId;
        }

        const customer = await stripe.customers.create({
            email,
            metadata: { userId },
        });

        await prisma.user.update({
            where: { id: userId },
            data: { gatewayCustomerId: customer.id },
        });

        return customer.id;
    }

    /**
     * Creates a Stripe Checkout Session for subscribing to a plan.
     */
    async createSubscriptionCheckout(
        userId: string,
        email: string,
        planSlug: string,
        options?: { successUrl?: string }
    ): Promise<{ success: true; data: { url: string } } | { success: false; message: string; code?: string }> {
        const plan = getPlanBySlug(planSlug);
        const stripePriceId = getPlanStripePriceId(planSlug);

        if (!plan || !stripePriceId) {
            return { success: false, message: "Plano não encontrado", code: "NOT_FOUND" };
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (user?.subscriptionStatus === "active") {
            return { success: false, message: "Usuário já possui uma assinatura ativa. Use o portal para alterar o plano.", code: "CONFLICT" };
        }

        const customerId = await this.ensureStripeCustomer(userId, email);

        const session = await stripe.checkout.sessions.create({
            mode: "subscription",
            customer: customerId,
            line_items: [{ price: stripePriceId, quantity: 1 }],
            success_url: options?.successUrl ?? `${APP_URL}/obrigado`,
            cancel_url: `${APP_URL}/planos`,
            metadata: { userId, planSlug, type: "subscription" },
            subscription_data: {
                metadata: { userId, planSlug },
            },
        });

        if (!session.url) {
            return { success: false, message: "Erro ao criar sessão de checkout" };
        }

        return { success: true, data: { url: session.url } };
    }

    /**
     * Creates a Stripe Checkout Session for a one-time credit package purchase.
     */
    async createCreditPackageCheckout(
        userId: string,
        email: string,
        packageSlug: string
    ): Promise<{ success: true; data: { url: string } } | { success: false; message: string; code?: string }> {
        const creditPackage = getPackageBySlug(packageSlug);
        const stripePriceId = getPackageStripePriceId(packageSlug);

        if (!creditPackage || !stripePriceId) {
            return { success: false, message: "Pacote de créditos não encontrado", code: "NOT_FOUND" };
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (user?.subscriptionStatus !== "active") {
            return { success: false, message: "Créditos avulsos só para quem tem assinatura ativa. Assine um plano primeiro.", code: "FORBIDDEN" };
        }

        const customerId = await this.ensureStripeCustomer(userId, email);

        const session = await stripe.checkout.sessions.create({
            mode: "payment",
            customer: customerId,
            line_items: [{ price: stripePriceId, quantity: 1 }],
            success_url: `${APP_URL}/obrigado`,
            cancel_url: `${APP_URL}/assinatura/pacotes`,
            metadata: { userId, packageSlug, type: "credit_package", credits: String(creditPackage.credits) },
        });

        if (!session.url) {
            return { success: false, message: "Erro ao criar sessão de checkout" };
        }

        return { success: true, data: { url: session.url } };
    }

    /**
     * Checkout do funil /lp: plano (opcional) + bumps de pagamento único na mesma sessão.
     * Com plano, é uma assinatura e os bumps entram só na primeira fatura; sem plano (quem
     * não tem computador e só leva o currículo), é um pagamento único. Nos dois casos o cartão
     * fica salvo para o OTO pós-compra (chargeLpOto).
     */
    async createLpCheckout(
        userId: string,
        email: string,
        input: { planSlug?: string; bumps: UpsellSlug[] }
    ): Promise<{ success: true; data: { url: string } } | { success: false; message: string; code?: string }> {
        const plan = input.planSlug ? getPlanBySlug(input.planSlug) : null;
        const planPriceId = input.planSlug ? getPlanStripePriceId(input.planSlug) : null;
        if (input.planSlug && (!plan || !planPriceId)) {
            return { success: false, message: "Plano não encontrado", code: "NOT_FOUND" };
        }

        const bumps = [...new Set(input.bumps)].filter((b) => UPSELLS[b].kind === "bump");
        const bumpPrices = bumps.map(getUpsellStripePriceId);
        if (bumpPrices.some((p) => !p)) {
            return { success: false, message: "Upsell sem preço configurado no Stripe", code: "NOT_FOUND" };
        }
        if (!plan && !bumps.length) {
            return { success: false, message: "Pedido vazio", code: "NOT_FOUND" };
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (plan && user?.subscriptionStatus === "active") {
            return { success: false, message: "Usuário já possui uma assinatura ativa.", code: "CONFLICT" };
        }

        const customerId = await this.ensureStripeCustomer(userId, email);
        const metadata = {
            userId,
            source: "lp",
            type: plan ? "subscription" : "lp_upsell",
            planSlug: plan?.slug ?? "",
            upsells: bumps.join(","),
        };

        const session = await stripe.checkout.sessions.create({
            mode: plan ? "subscription" : "payment",
            customer: customerId,
            line_items: [
                ...(planPriceId ? [{ price: planPriceId, quantity: 1 }] : []),
                ...bumpPrices.map((price) => ({ price: price!, quantity: 1 })),
            ],
            success_url: `${APP_URL}/lp?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${APP_URL}/lp?checkout=cancel`,
            metadata,
            ...(plan
                ? { subscription_data: { metadata: { userId, planSlug: plan.slug } } }
                : { payment_intent_data: { setup_future_usage: "off_session" as const, metadata } }),
        });

        if (!session.url) {
            return { success: false, message: "Erro ao criar sessão de checkout" };
        }

        return { success: true, data: { url: session.url } };
    }

    /**
     * OTO do funil /lp: cobra o upsell no cartão usado no checkout, sem pedir o cartão de novo.
     * Fatura avulsa com o Price do upsell, paga off_session. Idempotente por sessão + upsell:
     * clique duplo ou retry não cobra duas vezes.
     */
    async chargeLpOto(
        userId: string,
        checkoutSessionId: string,
        slug: UpsellSlug
    ): Promise<{ success: true } | { success: false; message: string; code?: string }> {
        const priceId = getUpsellStripePriceId(slug);
        if (UPSELLS[slug].kind !== "oto" || !priceId) {
            return { success: false, message: "Oferta não encontrada", code: "NOT_FOUND" };
        }

        const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, { expand: ["subscription", "payment_intent"] });
        if (session.metadata?.userId !== userId || session.metadata?.source !== "lp" || session.payment_status !== "paid") {
            return { success: false, message: "Compra não encontrada", code: "FORBIDDEN" };
        }

        const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id);
        const customerId = idOf(session.customer);
        const paymentMethodId =
            session.mode === "subscription"
                ? idOf((session.subscription as Stripe.Subscription | null)?.default_payment_method)
                : idOf((session.payment_intent as Stripe.PaymentIntent | null)?.payment_method);
        if (!customerId || !paymentMethodId) {
            return { success: false, message: "Cartão da compra não encontrado", code: "NOT_FOUND" };
        }

        const key = `lp-oto:${checkoutSessionId}:${slug}`;
        try {
            const invoice = await stripe.invoices.create(
                {
                    customer: customerId,
                    collection_method: "charge_automatically",
                    auto_advance: false,
                    pending_invoice_items_behavior: "exclude",
                    metadata: { userId, source: "lp", type: "lp_oto", upsell: slug, checkoutSessionId },
                },
                { idempotencyKey: `${key}:invoice` }
            );
            await stripe.invoiceItems.create(
                { customer: customerId, invoice: invoice.id, pricing: { price: priceId } },
                { idempotencyKey: `${key}:item` }
            );
            await stripe.invoices.finalizeInvoice(invoice.id!, {}, { idempotencyKey: `${key}:finalize` });
            const paid = await stripe.invoices.pay(
                invoice.id!,
                { payment_method: paymentMethodId, off_session: true },
                { idempotencyKey: `${key}:pay` }
            );
            return paid.status === "paid"
                ? { success: true }
                : { success: false, message: "Pagamento não aprovado", code: "PAYMENT_FAILED" };
        } catch (error) {
            // Cartão recusado ou banco pedindo autenticação (3DS) fora da sessão: a compra principal segue válida.
            console.error("Falha ao cobrar OTO da LP:", error);
            return { success: false, message: "Não foi possível cobrar no mesmo cartão", code: "PAYMENT_FAILED" };
        }
    }

    /**
     * Valida e carrega o que o upgrade precisa. O preço novo sai SEMPRE das STRIPE_PRICE_* do
     * servidor; do cliente vem só o slug. Confere também na Stripe (não só no banco) que a
     * assinatura é do cliente, está ativa e que o plano atual é menor que o novo.
     */
    private async resolveUpgrade(userId: string, planSlug: string) {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) return { success: false as const, message: "Usuário não encontrado", code: "NOT_FOUND" };

        const check = checkUpgrade({ subscriptionStatus: user.subscriptionStatus, currentSlug: user.planTier, targetSlug: planSlug });
        if (!check.ok) return { success: false as const, message: check.message, code: check.code };

        const newPriceId = getPlanStripePriceId(check.target.slug);
        if (!newPriceId || !user.stripeSubscriptionId || !user.gatewayCustomerId) {
            return { success: false as const, message: "Assinatura não encontrada", code: "NOT_FOUND" };
        }

        let subscription: Stripe.Subscription;
        try {
            subscription = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
        } catch (error) {
            if (isMissingInStripe(error)) return SUBSCRIPTION_MISSING;
            throw error;
        }
        const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
        const item = subscription.items.data.find((i) => getPlanByStripePriceId(i.price.id));
        if (customerId !== user.gatewayCustomerId || !item) {
            return { success: false as const, message: "Assinatura não encontrada", code: "NOT_FOUND" };
        }

        if (subscription.cancel_at_period_end || subscription.cancel_at) {
            return {
                success: false as const,
                message: "Sua assinatura está programada para cancelar no fim do ciclo. Reative-a pelo portal antes de fazer upgrade.",
                code: "CONFLICT",
            };
        }

        const live = checkUpgrade({
            subscriptionStatus: subscription.status,
            currentSlug: getPlanByStripePriceId(item.price.id)?.slug,
            targetSlug: check.target.slug,
        });
        if (!live.ok) return { success: false as const, message: live.message, code: live.code };

        const periodEnd = this.getSubscriptionPeriodEnd(subscription);
        const ceilingTier = effectiveCeilingTier(user, live.current.tier, periodEnd);
        return {
            success: true as const,
            user,
            subscription,
            item,
            newPriceId,
            current: live.current,
            target: live.target,
            ceilingTier,
            periodStartMs: item.current_period_start * 1000,
            periodEndMs: periodEnd.getTime(),
        };
    }

    /**
     * Prévia do upgrade: o valor proporcional que será cobrado agora (soma só das linhas de
     * proration da fatura prévia; a linha da próxima renovação fica de fora).
     */
    async previewUpgrade(
        userId: string,
        planSlug: string
    ): Promise<
        | { success: true; data: { amountDueInCents: number; currency: string; creditsToAdd: number } }
        | { success: false; message: string; code?: string }
    > {
        const resolved = await this.resolveUpgrade(userId, planSlug);
        if (!resolved.success) return resolved;

        try {
            const preview = await stripe.invoices.createPreview({
                customer: resolved.user.gatewayCustomerId!,
                subscription: resolved.subscription.id,
                subscription_details: {
                    items: [{ id: resolved.item.id, price: resolved.newPriceId }],
                    proration_behavior: "always_invoice",
                },
            });
            const prorations = preview.lines.data.filter((l) => l.parent?.subscription_item_details?.proration);
            if (prorations.length === 0) return { success: false, message: "Prévia indisponível", code: "PREVIEW_UNAVAILABLE" };
            const amountDueInCents = Math.max(0, prorations.reduce((sum, l) => sum + l.amount, 0));
            return {
                success: true,
                data: {
                    amountDueInCents,
                    currency: preview.currency,
                    // mesma regra do crédito real (proporcional ao tempo restante, respeitando o teto do ciclo)
                    creditsToAdd: upgradeCredits({
                        target: resolved.target,
                        ceilingTier: resolved.ceilingTier,
                        atMs: Date.now(),
                        periodStartMs: resolved.periodStartMs,
                        periodEndMs: resolved.periodEndMs,
                    }),
                },
            };
        } catch (error) {
            console.error("Falha na prévia de upgrade:", error);
            return { success: false, message: "Prévia indisponível", code: "PREVIEW_UNAVAILABLE" };
        }
    }

    /**
     * Upgrade de plano de quem já tem assinatura ativa: troca o preço do item existente
     * (nunca cria assinatura nova) e cobra a diferença proporcional agora. `error_if_incomplete`:
     * se o pagamento não passar, a Stripe não aplica a troca e nada é creditado.
     * Os créditos e o plano no banco entram por `handleSubscriptionUpdated`, que é idempotente
     * (o webhook da mesma troca depois não faz nada).
     */
    async upgradeSubscription(
        userId: string,
        planSlug: string
    ): Promise<
        | { success: true; data: { planSlug: string; creditsAdded: number } }
        | { success: false; message: string; code?: string }
    > {
        // Trava por usuário (compare-and-swap no banco): dois upgrades simultâneos, ainda que para
        // planos diferentes, não rodam juntos. A trava expira sozinha se o processo morrer no meio.
        const locked = await prisma.user.updateMany({
            where: { id: userId, OR: [{ upgradeLockedAt: null }, { upgradeLockedAt: { lt: new Date(Date.now() - UPGRADE_LOCK_MS) } }] },
            data: { upgradeLockedAt: new Date() },
        });
        if (locked.count === 0) {
            return { success: false, message: "Já existe um upgrade em andamento. Aguarde alguns segundos.", code: "CONFLICT" };
        }
        try {
            return await this.performUpgrade(userId, planSlug);
        } finally {
            await prisma.user.updateMany({ where: { id: userId }, data: { upgradeLockedAt: null } }).catch(() => {});
        }
    }

    private async performUpgrade(
        userId: string,
        planSlug: string
    ): Promise<
        | { success: true; data: { planSlug: string; creditsAdded: number } }
        | { success: false; message: string; code?: string }
    > {
        const resolved = await this.resolveUpgrade(userId, planSlug);
        if (!resolved.success) return resolved;
        const { subscription, item, newPriceId, target } = resolved;

        // dedupe de duplo clique/retry de rede na mesma janela de 1 min; depois disso uma nova
        // tentativa (ex.: cartão corrigido) gera chave nova, porque a Stripe repete erros por chave
        const bucket = Math.floor(Date.now() / 60_000);
        let updated: Stripe.Subscription;
        try {
            updated = await stripe.subscriptions.update(
                subscription.id,
                {
                    items: [{ id: item.id, price: newPriceId }],
                    proration_behavior: "always_invoice",
                    payment_behavior: "error_if_incomplete",
                    metadata: { planSlug: target.slug },
                },
                { idempotencyKey: `upgrade:${subscription.id}:${item.price.id}:${newPriceId}:${bucket}` }
            );
        } catch (error) {
            console.error("Falha ao fazer upgrade de assinatura:", error);
            if (isMissingInStripe(error)) return SUBSCRIPTION_MISSING;
            if (error instanceof Stripe.errors.StripeCardError || (error as { statusCode?: number })?.statusCode === 402) {
                return { success: false, message: "O pagamento não foi aprovado. Atualize o cartão pelo portal e tente de novo.", code: "PAYMENT_FAILED" };
            }
            return { success: false, message: "Não foi possível concluir o upgrade. Tente novamente.", code: "STRIPE_ERROR" };
        }

        // aplica já no banco, a partir do estado atual da Stripe (o webhook da mesma troca não repete)
        const { credited } = await this.handleSubscriptionUpdated(updated);

        return { success: true, data: { planSlug: target.slug, creditsAdded: credited } };
    }

    /**
     * Creates a Stripe Customer Portal session for managing subscriptions.
     */
    async createBillingPortalSession(
        userId: string
    ): Promise<{ success: true; data: { url: string } } | { success: false; message: string; code?: string }> {
        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user?.gatewayCustomerId) {
            return { success: false, message: "Usuário não possui conta no Stripe", code: "NOT_FOUND" };
        }

        const session = await stripe.billingPortal.sessions.create({
            customer: user.gatewayCustomerId,
            return_url: `${APP_URL}/assinatura`,
        });

        return { success: true, data: { url: session.url } };
    }

    // ==================== HELPERS ====================

    private getSubscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
        const sub = invoice.parent?.subscription_details?.subscription;
        if (!sub) return null;
        return typeof sub === "string" ? sub : sub.id;
    }

    /**
     * O plano da fatura. Procura em todas as linhas: na primeira fatura de uma assinatura vinda
     * da /lp, os bumps de pagamento único dividem a fatura com o plano e podem vir antes dele.
     */
    private getPlanFromInvoice(invoice: Stripe.Invoice) {
        for (const line of invoice.lines?.data ?? []) {
            const price = line.pricing?.price_details?.price;
            const priceId = typeof price === "string" ? price : price?.id;
            const plan = priceId ? getPlanByStripePriceId(priceId) : null;
            if (plan) return plan;
        }
        return null;
    }

    private getSubscriptionPeriodEnd(subscription: Stripe.Subscription): Date {
        const firstItem = subscription.items?.data?.[0];
        const periodEnd = firstItem?.current_period_end ?? subscription.cancel_at ?? Math.floor(Date.now() / 1000);
        return new Date(periodEnd * 1000);
    }

    // ==================== WEBHOOK HANDLERS ====================

    async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
        const metadata = session.metadata;
        if (!metadata?.userId) return;

        const userId = metadata.userId;
        const email = session.customer_details?.email ?? undefined;
        const name = session.customer_details?.name ?? undefined;

        if (metadata.type === "credit_package") {
            const packageSlug = metadata.packageSlug;
            if (!packageSlug) return;

            const creditPackage = getPackageBySlug(packageSlug);
            if (!creditPackage) return;

            await prisma.$transaction([
                prisma.user.update({
                    where: { id: userId },
                    data: {
                        credits: { increment: creditPackage.credits },
                    },
                }),
                prisma.transaction.create({
                    data: {
                        userId,
                        amount: creditPackage.credits,
                        type: "PURCHASE",
                        reference_id: session.id,
                        description: `Compra avulsa: ${creditPackage.name}`,
                        metadata: {
                            packageSlug,
                            credits: creditPackage.credits,
                            priceInCents: creditPackage.priceInCents,
                            stripeSessionId: session.id,
                        },
                    },
                }),
            ]);

            if (email) {
                await sendEmail({
                    to: email,
                    subject: `Compra confirmada: ${creditPackage.name}`,
                    react: PurchaseConfirmation({ name, productName: creditPackage.name, credits: creditPackage.credits, appUrl: APP_URL }),
                });
            }
        } else if (metadata.type === "subscription") {
            const subscriptionId =
                typeof session.subscription === "string"
                    ? session.subscription
                    : session.subscription?.id;

            if (subscriptionId) {
                await prisma.user.update({
                    where: { id: userId },
                    data: {
                        stripeSubscriptionId: subscriptionId,
                        subscriptionStatus: "active",
                        planTier: metadata.planSlug || "starter",
                    },
                });

                const plan = getPlanBySlug(metadata.planSlug || "starter");
                if (email && plan) {
                    await sendEmail({
                        to: email,
                        subject: `Assinatura confirmada: ${plan.name}`,
                        react: PurchaseConfirmation({ name, productName: `plano ${plan.name}`, credits: plan.credits, appUrl: APP_URL }),
                    });
                }
            }
        }
    }

    async handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
        // Fatura de troca de plano (upgrade): os créditos da troca entram em handleSubscriptionUpdated.
        // Tratar como renovação zeraria o saldo para o total do plano e creditaria em dobro.
        const subscriptionId = this.getSubscriptionIdFromInvoice(invoice);
        if (!subscriptionId) return;

        if (invoice.billing_reason === "subscription_update") {
            // a troca só vale depois de paga: ressincroniza com o estado atual da Stripe (idempotente)
            await this.handleSubscriptionUpdated({ id: subscriptionId } as Stripe.Subscription);
            return;
        }

        const user = await prisma.user.findFirst({
            where: { stripeSubscriptionId: subscriptionId },
        });
        if (!user) return;

        const plan = this.getPlanFromInvoice(invoice);
        if (!plan) return;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const currentPeriodEnd = this.getSubscriptionPeriodEnd(subscription);

        await prisma.$transaction([
            prisma.user.update({
                where: { id: user.id },
                data: {
                    credits: plan.credits,
                    planTier: plan.slug,
                    subscriptionStatus: "active",
                    currentPeriodEnd,
                    // renovação redefine o teto do ciclo: o saldo volta ao total do plano
                    cycleMaxTier: plan.tier,
                    cycleMaxTierEnd: currentPeriodEnd,
                },
            }),
            prisma.transaction.create({
                data: {
                    userId: user.id,
                    amount: plan.credits,
                    type: "SUBSCRIPTION_CREDIT",
                    reference_id: invoice.id || subscriptionId,
                    description: `Renovação mensal: ${plan.name} — ${plan.credits} créditos`,
                    metadata: {
                        planSlug: plan.slug,
                        planCredits: plan.credits,
                        invoiceId: invoice.id,
                        previousBalance: user.credits,
                    },
                },
            }),
        ]);
    }

    async handleInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
        const subscriptionId = this.getSubscriptionIdFromInvoice(invoice);
        if (!subscriptionId) return;

        await prisma.user.updateMany({
            where: { stripeSubscriptionId: subscriptionId },
            data: { subscriptionStatus: "past_due" },
        });
    }

    /**
     * Sincroniza o plano/créditos do usuário com o estado ATUAL da assinatura na Stripe (reconsulta;
     * o snapshot do evento é ignorado, então evento atrasado ou fora de ordem não regride o plano).
     *
     * - status diferente de `active`: só status e fim do ciclo (nada de plano novo nem crédito).
     * - downgrade: troca o plano sem créditos e registra o teto do ciclo (o plano maior já creditado).
     * - upgrade: só vale com a fatura da troca PAGA; credita (ver `upgradeCredits`) apenas o que
     *   excede o teto do ciclo, que sobe para o plano novo.
     * Tudo num compare-and-swap em plano + teto: entrega duplicada ou concorrente não credita de novo.
     * Devolve os créditos concedidos agora.
     */
    async handleSubscriptionUpdated(eventSubscription: Stripe.Subscription): Promise<{ credited: number }> {
        const none = { credited: 0 };
        const subscription = await stripe.subscriptions.retrieve(eventSubscription.id, { expand: ["latest_invoice"] });

        const user = await prisma.user.findFirst({
            where: { stripeSubscriptionId: subscription.id },
        });
        if (!user) return none;

        const newPriceId = subscription.items.data[0]?.price?.id;
        if (!newPriceId) return none;

        const newPlan = getPlanByStripePriceId(newPriceId);
        if (!newPlan) return none;

        const oldPlan = getPlanBySlug(user.planTier);
        const currentPeriodEnd = this.getSubscriptionPeriodEnd(subscription);
        const subscriptionStatus = subscription.status;

        const statusOnly = async () => {
            await prisma.user.update({ where: { id: user.id }, data: { subscriptionStatus, currentPeriodEnd } });
            return none;
        };

        // sem pagamento em dia (past_due, incomplete…) não promove plano nem credita
        if (subscriptionStatus !== "active") return statusOnly();

        if (!oldPlan || newPlan.slug === oldPlan.slug) {
            await prisma.user.update({
                where: { id: user.id },
                data: { planTier: newPlan.slug, subscriptionStatus, currentPeriodEnd },
            });
            return none;
        }

        const ceilingTier = effectiveCeilingTier(user, oldPlan.tier, currentPeriodEnd);
        const cas = { id: user.id, planTier: user.planTier, cycleMaxTier: user.cycleMaxTier, cycleMaxTierEnd: user.cycleMaxTierEnd };

        if (newPlan.tier < oldPlan.tier) {
            // downgrade: sem créditos; o teto guarda o plano maior do ciclo para um upgrade de volta não creditar de novo
            await prisma.user.updateMany({
                where: cas,
                data: { planTier: newPlan.slug, subscriptionStatus, currentPeriodEnd, cycleMaxTier: ceilingTier, cycleMaxTierEnd: currentPeriodEnd },
            });
            return none;
        }

        // upgrade: só com a fatura PAGA DESTA troca. Não basta ser "subscription_update": a fatura precisa
        // ser do ciclo atual, ter a linha do plano NOVO (amount >= 0) e nunca ter autorizado um upgrade antes.
        const invoice = typeof subscription.latest_invoice === "object" ? subscription.latest_invoice : null;
        const item = subscription.items.data[0];
        if (!item) return none;
        const invoiceKey = invoice?.id ? `plan-upgrade:${invoice.id}` : null;
        const isThisUpgrade =
            !!invoice &&
            !!invoiceKey &&
            invoice.status === "paid" &&
            invoice.billing_reason === "subscription_update" &&
            invoice.created * 1000 >= item.current_period_start * 1000 &&
            (invoice.lines?.data ?? []).some((line) => {
                const price = line.pricing?.price_details?.price;
                return (typeof price === "string" ? price : price?.id) === newPriceId && line.amount >= 0;
            });
        if (!invoice || !invoiceKey || !isThisUpgrade) return statusOnly();
        if (await prisma.transaction.findFirst({ where: { idempotencyKey: invoiceKey } })) return statusOnly(); // fatura já usada
        const credits = upgradeCredits({
            target: newPlan,
            ceilingTier,
            atMs: invoice.created * 1000, // momento da troca = momento em que a Stripe calculou a proporção
            periodStartMs: item.current_period_start * 1000,
            periodEndMs: currentPeriodEnd.getTime(),
        });

        let credited = 0;
        await prisma.$transaction(async (tx) => {
            const swapped = await tx.user.updateMany({
                where: cas,
                data: {
                    planTier: newPlan.slug,
                    subscriptionStatus,
                    currentPeriodEnd,
                    cycleMaxTier: Math.max(ceilingTier, newPlan.tier),
                    cycleMaxTierEnd: currentPeriodEnd,
                    ...(credits > 0 ? { credits: { increment: credits } } : {}),
                },
            });
            if (swapped.count === 0 || credits === 0) return;

            await tx.transaction.create({
                data: {
                    userId: user.id,
                    amount: credits,
                    type: "BONUS",
                    reference_id: subscription.id,
                    // uma fatura só autoriza um upgrade: a chave única também segura corrida entre entregas
                    idempotencyKey: invoiceKey,
                    description: `Upgrade de plano: ${oldPlan.name} → ${newPlan.name} (+${credits} créditos, proporcional ao ciclo)`,
                    metadata: { oldPlan: oldPlan.slug, newPlan: newPlan.slug, credits, ceilingTier, invoiceId: invoice.id },
                },
            });
            credited = credits;
        });
        return { credited };
    }

    async handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
        const user = await prisma.user.findFirst({
            where: { stripeSubscriptionId: subscription.id },
        });
        if (!user) return;

        const currentPeriodEnd = this.getSubscriptionPeriodEnd(subscription);

        await prisma.user.update({
            where: { id: user.id },
            data: {
                subscriptionStatus: "canceled",
                currentPeriodEnd,
            },
        });
    }
}

export const stripeService = new StripeService();
