"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Mantém um overlay montado até a animação de saída terminar.
 * `mounted`: renderize enquanto for true. `closing`: aplique a classe *-out (animate-fade-out etc.).
 * `ms` = duração da animação de saída; com prefers-reduced-motion desmonta na hora (0 ms).
 */
export function usePresence(open: boolean, ms: number) {
    const [mounted, setMounted] = useState(open)

    useEffect(() => {
        if (open) {
            setMounted(true)
            return
        }
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        const timer = setTimeout(() => setMounted(false), reduce ? 0 : ms)
        return () => clearTimeout(timer)
    }, [open, ms])

    return { mounted: open || mounted, closing: !open && mounted }
}

/**
 * Saída para quem é desmontado pelo pai (`{x && <Modal onClose=.../>}`): `leave()` liga `leaving`
 * (aplique a classe *-out) e só chama `onClose` depois de `ms`. Chamadas repetidas são ignoradas;
 * se o pai não desmontar depois do onClose, o estado volta ao normal.
 */
export function useLeave(onClose: () => void, ms: number) {
    const [leaving, setLeaving] = useState(false)
    const started = useRef(false)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const closeRef = useRef(onClose)
    closeRef.current = onClose

    const leave = useCallback(() => {
        if (started.current) return
        started.current = true
        setLeaving(true)
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        timer.current = setTimeout(() => {
            closeRef.current()
            // o pai pode recusar o fechamento (ainda montado): volta ao normal em vez de ficar invisível e travado
            started.current = false
            setLeaving(false)
        }, reduce ? 0 : ms)
    }, [ms])

    useEffect(() => () => clearTimeout(timer.current), [])

    return { leaving, leave }
}
