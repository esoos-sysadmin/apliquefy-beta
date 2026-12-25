import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "../../../components/organisms/AuthShell";
import { authAppearance } from "../../../components/organisms/auth-appearance";

const DEFAULT_REDIRECT = "/inicio";

function isSafeRedirect(value: string | undefined): value is string {
    return typeof value === "string" && value.startsWith("/");
}

export default async function Login({
    searchParams,
}: {
    searchParams: Promise<{ redirect_url?: string | string[] }>;
}) {
    const params = await searchParams;
    const raw = Array.isArray(params.redirect_url) ? params.redirect_url[0] : params.redirect_url;

    let redirect = DEFAULT_REDIRECT;
    if (isSafeRedirect(raw)) {
        redirect = raw;
    } else if (raw) {
        try {
            const url = new URL(raw);
            redirect = `${url.pathname}${url.search}${url.hash}`;
        } catch {
            redirect = DEFAULT_REDIRECT;
        }
    }

    return (
        <AuthShell>
            {/* Cadastro só acontece na compra (/cadastro via checkout): sem o link "Registre-se" aqui. */}
            <SignIn
                forceRedirectUrl={redirect}
                signUpForceRedirectUrl={redirect}
                appearance={{ elements: { ...authAppearance.elements, footerAction: { display: "none" } } }}
            />
        </AuthShell>
    );
}
