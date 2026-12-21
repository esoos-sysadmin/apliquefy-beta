import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { stripeService } from "../../../../../backend/modules/stripe/stripe.service";
import { upgradeErrorStatus } from "../../../../../backend/modules/stripe/upgrade-rules";

/** Prévia do valor proporcional que o upgrade cobra agora. GET /api/stripe/upgrade/preview?planSlug=... */
export async function GET(request: Request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ message: "Usuário não autenticado" }, { status: 401 });
        }

        const planSlug = new URL(request.url).searchParams.get("planSlug");
        if (!planSlug) {
            return NextResponse.json({ message: "Informe planSlug" }, { status: 400 });
        }

        const result = await stripeService.previewUpgrade(userId, planSlug);
        if (!result.success) {
            return NextResponse.json({ message: result.message, code: result.code }, { status: upgradeErrorStatus(result.code) });
        }

        return NextResponse.json({ data: result.data }, { status: 200 });
    } catch (error) {
        console.error("Erro na rota GET /api/stripe/upgrade/preview:", error);
        return NextResponse.json({ message: "Erro interno do servidor" }, { status: 500 });
    }
}
