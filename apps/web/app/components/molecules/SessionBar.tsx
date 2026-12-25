"use client"

import { SignOutButton } from "@clerk/nextjs"
import { useSessionUser } from "../../lib/auth/client/clerk"

/** Linha discreta "Logado como … · Sair" para as telas públicas (planos, obrigado). Sem sessão, nada. */
export function SessionBar() {
    const { user, isSignedIn } = useSessionUser()
    if (!isSignedIn) return null

    return (
        // canto superior direito; no mobile o e-mail encolhe (truncate) e o "Sair" mantém a área de toque
        <div className="absolute right-4 top-4 flex max-w-[calc(100%-2rem)] items-center gap-1 text-sm text-muted">
            <span className="min-w-0 truncate">Logado como {user?.primaryEmailAddress?.emailAddress}</span>
            <SignOutButton redirectUrl="/login">
                <button type="button" className="inline-flex h-9 shrink-0 items-center rounded-lg px-3 font-semibold text-accent-text hover:bg-sunken">
                    Sair
                </button>
            </SignOutButton>
        </div>
    )
}
