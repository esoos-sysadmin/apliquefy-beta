import { NextResponse } from "next/server";
import { SUBSCRIPTION_REQUIRED, userHasActivePlan } from "../../../../backend/modules/access/access";
import { getAuthSession, getCurrentSessionUser, getDesktopSessionToken } from "../../../lib/auth/server/clerk";

export async function GET() {
    const { userId } = await getAuthSession();

    if (!userId) {
        return NextResponse.json(
            { authenticated: false, message: "User is not authenticated" },
            { status: 401 }
        );
    }

    const user = await getCurrentSessionUser();
    const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? null;

    // Rota pública no proxy (o desktop troca cookie por token): o paywall tem que valer aqui também.
    if (!(await userHasActivePlan(userId, async () => email ?? undefined))) {
        return NextResponse.json(SUBSCRIPTION_REQUIRED, { status: 402 });
    }

    const { tokenTemplate, token } = await getDesktopSessionToken();

    if (!token) {
        return NextResponse.json(
            {
                authenticated: false,
                message: `No Clerk JWT template available for desktop auth: ${tokenTemplate}`,
            },
            { status: 401 }
        );
    }

    const displayName =
        [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
        user?.username ||
        email;

    return NextResponse.json({
        authenticated: true,
        userId,
        email,
        displayName,
        token,
    });
}
