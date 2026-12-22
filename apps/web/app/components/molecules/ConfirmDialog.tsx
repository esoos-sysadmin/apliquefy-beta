"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { usePresence } from "../../hooks/use-presence";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    description: ReactNode;
    confirmLabel: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}

export function ConfirmDialog({
    open,
    title,
    description,
    confirmLabel,
    cancelLabel = "Cancelar",
    danger = false,
    loading = false,
    onCancel,
    onConfirm,
}: ConfirmDialogProps) {
    const ref = useRef<HTMLDivElement>(null);
    // fica montado até a saída (fade + scale-out) terminar
    const { mounted, closing } = usePresence(open, 200);
    const cancelRef = useRef(onCancel);
    cancelRef.current = onCancel;

    // Esc cancela (em captura: não fecha também o painel/modal por baixo) e o foco entra no diálogo
    useEffect(() => {
        if (!open) return;
        const previous = document.activeElement as HTMLElement | null;
        ref.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.stopImmediatePropagation();
            cancelRef.current();
        };
        document.addEventListener("keydown", onKey, true);
        return () => {
            document.removeEventListener("keydown", onKey, true);
            previous?.focus?.();
        };
    }, [open]);

    if (!mounted) {
        return null;
    }

    return (
        <div className={`fixed inset-0 z-[90] flex items-center justify-center bg-ap-ink/80 px-4 backdrop-blur-sm ${closing ? "pointer-events-none animate-fade-out" : "animate-fade-in"}`}>
            <div
                ref={ref}
                role="alertdialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className={`max-h-full w-full max-w-md overflow-y-auto rounded-[24px] focus:outline-none ${closing ? "animate-scale-out" : "animate-scale-in"} border border-line-strong bg-surface p-5 sm:p-6 shadow-[0_30px_80px_rgba(0,0,0,0.5)]`}>
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                                danger
                                    ? "border-rose-500/20 bg-rose-500/10 text-rose-300"
                                    : "border-amber-500/20 bg-amber-500/10 text-amber-300"
                            }`}
                        >
                            <AlertTriangle className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-lg font-semibold text-fg">{title}</h2>
                            <div className="mt-2 text-sm leading-6 text-slate-400">{description}</div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onCancel}
                        className="shrink-0 rounded-xl p-3 text-slate-500 transition hover:bg-raised hover:text-fg"
                        aria-label="Fechar confirmação"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-line-strong px-4 sm:w-auto text-sm font-semibold text-slate-300 transition hover:border-line-strong hover:text-fg"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading}
                        className={`inline-flex h-11 w-full items-center justify-center rounded-xl px-5 sm:w-auto text-sm font-semibold text-white transition ${
                            danger ? "bg-rose-600 hover:bg-rose-500" : "bg-accent hover:bg-accent-hover"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                        {loading ? "Processando..." : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
