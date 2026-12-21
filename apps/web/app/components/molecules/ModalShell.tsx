"use client"

import { useEffect, useRef } from "react"
import { X } from "lucide-react"

/**
 * Casca de diálogo: fundo, role="dialog", Esc e clique fora fecham, foco entra no diálogo.
 * O conteúdo (cabeçalho, corpo, ações) fica por conta de quem usa.
 */
export function ModalShell({
    labelledBy,
    onClose,
    closeLabel = "Fechar",
    children,
}: {
    labelledBy: string
    onClose: () => void
    closeLabel?: string
    children: React.ReactNode
}) {
    const ref = useRef<HTMLDivElement>(null)
    // onClose pode mudar a cada render do pai; o efeito (e o foco) roda só ao abrir
    const closeRef = useRef(onClose)
    closeRef.current = onClose

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null
        ref.current?.focus()
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") closeRef.current()
        }
        document.addEventListener("keydown", onKey)
        return () => {
            document.removeEventListener("keydown", onKey)
            previous?.focus?.()
        }
    }, [])

    return (
        <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-ap-ink/80 backdrop-blur-sm sm:items-center sm:px-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose()
            }}
        >
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line-strong bg-surface p-5 shadow-[0_30px_80px_rgba(0,0,0,0.5)] focus:outline-none sm:rounded-3xl sm:p-7"
            >
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl text-muted transition hover:bg-raised hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                    <X size={18} />
                </button>
                {children}
            </div>
        </div>
    )
}
