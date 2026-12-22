"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";

type ToastVariant = "success" | "error";

interface ToastItem {
    id: number;
    title: string;
    variant: ToastVariant;
    leaving?: boolean;
}

// precisa bater com --motion-base (animate-fade-out / .collapsible)
const EXIT_MS = 200;

type Listener = (toast: Omit<ToastItem, "id">) => void;

const listeners = new Set<Listener>();

function emit(toast: Omit<ToastItem, "id">) {
    listeners.forEach((listener) => listener(toast));
}

export const toast = {
    success(message: string) {
        emit({ title: message, variant: "success" });
    },
    error(message: string) {
        emit({ title: message, variant: "error" });
    },
};

const ToastContext = createContext<typeof toast>(toast);

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);

    // um timer por toast: auto-dismiss de 4s e, depois, o da saída. Fechar no X cancela o de 4s.
    const timers = useRef(new Map<number, number>());
    const leaving = useRef(new Set<number>());

    // saída: marca `leaving` (fade-out + colapsa a altura, os de baixo sobem suave) e remove no fim
    const dismiss = useCallback((id: number) => {
        if (leaving.current.has(id)) return;
        leaving.current.add(id);
        window.clearTimeout(timers.current.get(id));
        setItems((current) => current.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        timers.current.set(
            id,
            window.setTimeout(() => {
                timers.current.delete(id);
                leaving.current.delete(id);
                setItems((current) => current.filter((item) => item.id !== id));
            }, reduce ? 0 : EXIT_MS),
        );
    }, []);

    useEffect(() => {
        const pending = timers.current;
        const exiting = leaving.current;
        const listener: Listener = (item) => {
            const id = Date.now() + Math.random();
            setItems((current) => [...current, { ...item, id }]);
            pending.set(id, window.setTimeout(() => dismiss(id), 4000));
        };

        listeners.add(listener);

        return () => {
            listeners.delete(listener);
            pending.forEach((timer) => window.clearTimeout(timer));
            pending.clear();
            exiting.clear();
        };
    }, [dismiss]);

    const value = useMemo(() => toast, []);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="pointer-events-none fixed left-4 right-4 top-4 z-[100] flex max-w-sm sm:left-auto sm:w-full flex-col">
                {items.map((item) => (
                    // .collapsible encolhe a linha ao sair (overflow visível: não corta a sombra); o espaço entre toasts é o pb-3
                    <div key={item.id} className="collapsible" data-open={!item.leaving}>
                    <div className="!overflow-visible">
                    <div className="pb-3">
                    <div
                        className={`flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-[0_24px_60px_rgba(2,6,23,0.45)] ${
                            item.leaving ? "pointer-events-none animate-fade-out" : "pointer-events-auto animate-slide-up"
                        } ${
                            item.variant === "success"
                                ? "border-emerald-500/30 bg-surface text-emerald-100"
                                : "border-rose-500/30 bg-surface text-rose-100"
                        }`}
                    >
                        {item.variant === "success" ? (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                        ) : (
                            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
                        )}
                        <div className="min-w-0 flex-1 text-sm font-medium">{item.title}</div>
                        <button
                            type="button"
                            onClick={() => dismiss(item.id)}
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-fg/10 hover:text-fg"
                            aria-label="Fechar notificação"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    </div>
                    </div>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    return useContext(ToastContext);
}
