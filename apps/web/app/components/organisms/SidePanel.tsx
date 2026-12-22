"use client"

import { useEffect, useRef, useState } from "react"

const FOCUSABLE =
    'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,[role="combobox"],[tabindex]:not([tabindex="-1"])'
// precisa bater com duration-[280ms] abaixo
const DURATION = 280

/**
 * Painel lateral à direita (md+) / bottom sheet (celular), por cima da página, com fundo escurecido.
 * Entra e sai deslizando (ease-in-out); `closing` toca a saída e chama `onClosed` ao terminar (aí o pai desmonta).
 * role=dialog, foco preso e devolvido a quem abriu, Esc e clique no fundo chamam onClose
 * (quem usa decide se fecha: pode haver alteração não salva). Cabeçalho e conteúdo ficam por conta de quem usa.
 * `fullOnMobile`: no celular ocupa a tela toda (edição) em vez de sheet.
 */
export function SidePanel({
    labelledBy,
    onClose,
    closing = false,
    onClosed,
    fullOnMobile = false,
    children,
}: {
    labelledBy: string
    onClose: () => void
    closing?: boolean
    onClosed?: () => void
    fullOnMobile?: boolean
    children: React.ReactNode
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [shown, setShown] = useState(false)
    // onClose/onClosed mudam a cada render do pai; os efeitos rodam só ao abrir / ao começar a fechar
    const closeRef = useRef(onClose)
    closeRef.current = onClose
    const closedRef = useRef(onClosed)
    closedRef.current = onClosed
    const closingRef = useRef(closing)
    closingRef.current = closing

    useEffect(() => {
        const panel = ref.current
        const previous = document.activeElement as HTMLElement | null
        panel?.focus()
        panel?.getBoundingClientRect() // fixa o estado inicial (fora da tela) antes de animar a entrada
        setShown(true)
        // o scroll fica no <html> (globals.css põe overflow-x:hidden nele, então o do body não vale sozinho)
        const targets = [document.documentElement, document.body]
        const previousOverflow = targets.map((el) => el.style.overflow)
        targets.forEach((el) => (el.style.overflow = "hidden"))
        const onKey = (event: KeyboardEvent) => {
            if (closingRef.current) return
            if (event.key === "Escape") return closeRef.current()
            if (event.key !== "Tab" || !panel || !panel.contains(document.activeElement)) return
            const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null)
            if (!items.length) return
            const first = items[0]!
            const last = items[items.length - 1]!
            if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
            }
        }
        document.addEventListener("keydown", onKey)
        return () => {
            document.removeEventListener("keydown", onKey)
            targets.forEach((el, i) => (el.style.overflow = previousOverflow[i] ?? ""))
            previous?.focus?.()
        }
    }, [])

    // espera a saída animar antes de avisar o pai (sem movimento: desmonta já)
    useEffect(() => {
        if (!closing) return
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        const timer = setTimeout(() => closedRef.current?.(), reduce ? 0 : DURATION)
        return () => clearTimeout(timer)
    }, [closing])

    const visible = shown && !closing
    const motion = "transition-[opacity,transform] duration-[280ms] ease-in-out motion-reduce:transition-none"

    return (
        <div className="fixed inset-0 z-[80] flex items-end justify-center md:items-stretch md:justify-end">
            <div
                aria-hidden
                onMouseDown={() => !closing && onClose()}
                className={`absolute inset-0 bg-black/60 md:bg-black/30 ${motion} ${visible ? "opacity-100" : "opacity-0"}`}
            />
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                className={`relative flex w-full flex-col border-line-strong bg-surface focus:outline-none md:h-auto md:max-h-none md:w-[560px] md:rounded-none md:border-0 md:border-l md:shadow-[-24px_0_48px_rgba(20,18,28,0.18)] ${motion} ${
                    fullOnMobile ? "h-[100dvh] max-h-none rounded-none border-0" : "max-h-[92dvh] rounded-t-3xl border shadow-[0_-12px_40px_rgba(20,18,28,0.25)]"
                } ${visible ? "translate-y-0 md:translate-x-0" : "translate-y-full md:translate-y-0 md:translate-x-full"}`}
            >
                {!fullOnMobile && <div aria-hidden className="mx-auto mt-2 h-1 w-10 flex-none rounded-full bg-line-strong md:hidden" />}
                {children}
            </div>
        </div>
    )
}
