"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Movimento de listas editáveis cujos itens têm chave por índice (formulário do currículo):
 * - `isNew(i)`: item recém-adicionado (os do 1º render não animam entrada);
 * - `remove(i)`: marca o item como `removing` e só chama `onRemove` depois da saída (fade-out + colapso).
 * Sem movimento reduzido: remove na hora.
 */
export function useListMotion(count: number, onRemove: (index: number) => void, exitMs = 200) {
    const known = useRef(count); // contagem já vista antes deste render
    const [removing, setRemoving] = useState<number | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => {
        known.current = count;
    });
    // sair da tela durante a saída não deve chamar onRemove depois de desmontar
    useEffect(() => () => clearTimeout(timer.current), []);

    const isNew = (i: number) => i >= known.current;
    const isRemoving = (i: number) => removing === i;

    function remove(i: number) {
        if (removing !== null) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onRemove(i);
        setRemoving(i);
        timer.current = setTimeout(() => {
            setRemoving(null);
            onRemove(i);
        }, exitMs);
    }

    return { isNew, isRemoving, remove };
}

/** Item da lista: card com entrada (slide-up) e saída (fade-out + colapso de altura). `overflow` visível quando aberto, para não cortar o seletor de datas. */
export const itemMotion = {
    wrap: "collapsible [&[data-open=true]>*]:overflow-visible",
    enter: "animate-slide-up",
    exit: "animate-fade-out",
};
