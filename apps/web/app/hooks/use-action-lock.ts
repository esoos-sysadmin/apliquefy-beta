"use client"

import { useRef, useState } from "react"

/**
 * Trava de ação única (compra, assinatura): o ref bloqueia o segundo clique no mesmo tick,
 * antes de o estado re-renderizar. `action` devolve false quando falhou; qualquer outro
 * retorno conta como sucesso e a trava fica ligada (a página vai navegar para o Stripe).
 * Só erro destrava.
 */
export function useActionLock() {
    const locked = useRef(false)
    const [activeKey, setActiveKey] = useState<string | null>(null)

    async function run(key: string, action: () => Promise<boolean | void>) {
        if (locked.current) return
        locked.current = true
        setActiveKey(key)
        let ok = false
        try {
            ok = (await action()) !== false
        } finally {
            if (!ok) {
                locked.current = false
                setActiveKey(null)
            }
        }
    }

    return { busy: activeKey !== null, activeKey, run }
}
