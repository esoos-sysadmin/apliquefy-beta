"use client"

import { SignOutButton } from "@clerk/nextjs"
import { useSessionUser } from "../../lib/auth/client/clerk"

/** Linha discreta "Logado como … · Sair / trocar de conta" para as telas públicas (planos, obrigado). Sem sessão, nada. */
export function SessionBar() {
    const { user, isSignedIn } = useSessionUser()
    if (!isSignedIn) return null

    return (
        <p className="absolute inset-x-0 top-4 px-4 text-center text-xs text-muted">
            Logado como {user?.primaryEmailAddress?.emailAddress} ·{" "}
            <SignOutButton redirectUrl="/login">
                <button type="button" className="font-semibold text-accent-text underline-offset-2 hover:underline">
                    Sair / trocar de conta
                </button>
            </SignOutButton>
        </p>
    )
}
