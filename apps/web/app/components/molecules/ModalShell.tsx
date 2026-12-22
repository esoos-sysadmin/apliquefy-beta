"use client"

import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import { useLeave } from "../../hooks/use-presence"

// precisa cobrir a maior saída (sheet-out, 280ms)
const EXIT_MS = 280

/**
 * Casca de diálogo: fundo, role="dialog", Esc e clique fora fecham, foco entra no diálogo.
 * O conteúdo (cabeçalho, corpo, ações) fica por conta de quem usa; pode ser função `(close) => ...`
 * para botões que fecham com a animação de saída.
 * Entra com fade no fundo + scale-in (desktop) / sheet-in (celular) e sai ao contrário.
 * Saída: se o pai controla (`closing` boolean, ex.: usePresence), o pai desmonta; senão a própria casca
 * toca a saída e só então chama onClose. `instant`: sem entrada (troca de tela dentro do mesmo fluxo;
 * quem usa faz fade-in do corpo).
 */
export function ModalShell({
    labelledBy,
    onClose,
    closeLabel = "Fechar",
    closing,
    instant = false,
    preventClose = false,
    children,
}: {
    labelledBy: string
    onClose: () => void
    closeLabel?: string
    closing?: boolean
    instant?: boolean
    /** bloqueia Esc, clique fora e X ANTES de começar a saída (ex.: ação em andamento) */
    preventClose?: boolean
    children: React.ReactNode | ((close: () => void) => React.ReactNode)
}) {
    const ref = useRef<HTMLDivElement>(null)
    // onClose pode mudar a cada render do pai; o efeito (e o foco) roda só ao abrir
    const closeRef = useRef(onClose)
    closeRef.current = onClose
    const { leaving, leave } = useLeave(onClose, EXIT_MS)
    const managed = closing !== undefined
    const exiting = managed ? closing : leaving
    const close = preventClose ? () => {} : managed ? onClose : leave
    const closeNow = useRef(close)
    closeNow.current = close

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null
        ref.current?.focus()
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") closeNow.current()
        }
        document.addEventListener("keydown", onKey)
        return () => {
            document.removeEventListener("keydown", onKey)
            previous?.focus?.()
        }
    }, [])

    return (
        <div
            className={`fixed inset-0 z-[90] flex items-end justify-center bg-ap-ink/80 backdrop-blur-sm sm:items-center sm:px-4 ${
                exiting ? "pointer-events-none animate-fade-out" : instant ? "" : "animate-fade-in"
            }`}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) close()
            }}
        >
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                className={`relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line-strong bg-surface p-5 shadow-[0_30px_80px_rgba(0,0,0,0.5)] focus:outline-none sm:rounded-3xl sm:p-7 ${
                    exiting ? "animate-sheet-out sm:animate-scale-out" : instant ? "" : "animate-sheet-in sm:animate-scale-in"
                }`}
            >
                <button
                    type="button"
                    onClick={close}
                    aria-label={closeLabel}
                    className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl text-muted transition hover:bg-raised hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                    <X size={18} />
                </button>
                {typeof children === "function" ? children(close) : children}
            </div>
        </div>
    )
}
