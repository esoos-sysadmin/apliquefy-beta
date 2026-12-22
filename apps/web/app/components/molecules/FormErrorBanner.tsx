"use client";

import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import type { FieldError } from "../../lib/format-field-errors";

interface FormErrorBannerProps {
    title?: string;
    errors: FieldError[];
}

export function FormErrorBanner({ title = "Não foi possível salvar. Corrija os campos abaixo:", errors }: FormErrorBannerProps) {
    const ref = useRef<HTMLDivElement>(null);
    // Erro novo a cada salvar falho (o array muda): rola até o aviso para o usuário vê-lo.
    useEffect(() => {
        ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, [errors]);

    if (errors.length === 0) return null;

    return (
        <div
            ref={ref}
            role="alert"
            className="animate-slide-up"
            style={{
                background: "rgb(var(--c-red-500) / 0.08)",
                border: "1px solid rgb(var(--c-red-500) / 0.35)",
                borderRadius: 12,
                padding: "14px 16px",
                marginBottom: 20,
                color: "rgb(var(--c-rose-300))",
                fontSize: 14,
            }}
        >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontWeight: 600, color: "rgb(var(--c-rose-200))" }}>
                <AlertCircle size={16} />
                <span>{title}</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
                {errors.map((err, i) => (
                    <li key={`${err.path}-${i}`}>
                        <strong style={{ color: "rgb(var(--c-rose-200))" }}>{err.label}:</strong> {err.message}
                    </li>
                ))}
            </ul>
        </div>
    );
}
