import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { stripeService } from "../../../../backend/modules/stripe/stripe.service";
import { upgradeErrorStatus } from "../../../../backend/modules/stripe/upgrade-rules";

const bodySchema = z.object({ planSlug: z.string().min(1) });

/** Upgrade de plano de quem tem assinatura ativa. O preço é decidido no servidor: só o slug vem do cliente. */
export async function POST(request: Request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ message: "Usuário não autenticado" }, { status: 401 });
        }

        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) {
            return NextResponse.json({ message: "Informe planSlug" }, { status: 400 });
        }

        const result = await stripeService.upgradeSubscription(userId, body.data.planSlug);
        if (!result.success) {
            return NextResponse.json({ message: result.message, code: result.code }, { status: upgradeErrorStatus(result.code) });
        }

        return NextResponse.json({ data: result.data }, { status: 200 });
    } catch (error) {
        console.error("Erro na rota POST /api/stripe/upgrade:", error);
        return NextResponse.json({ message: "Erro interno do servidor" }, { status: 500 });
    }
}
