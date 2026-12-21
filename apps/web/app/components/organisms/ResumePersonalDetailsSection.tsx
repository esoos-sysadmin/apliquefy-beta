"use client";

import { inputStyle, sectionStyle, sectionTitle, labelStyle, gridTwoClass, errorStyle } from "../../lib/constants/resume-styles";
import { seniorityOptions } from "../../lib/constants/resume-form";
import type { ResumeFormPersonalInfo } from "../../types/resume-form";

type TextField = Exclude<keyof ResumeFormPersonalInfo, "seniority" | "professionalSummary">;

// [campo, rótulo, placeholder, tipo, ocupa a linha inteira]
const TEXT_FIELDS: [TextField, string, string, string?, boolean?][] = [
    ["name", "Nome completo *", "Seu nome completo"],
    ["jobTitle", "Título profissional *", "Ex: Desenvolvedor Frontend Sênior"],
    ["email", "E-mail *", "seu@email.com", "email"],
    ["contact", "Telefone *", "(11) 99999-9999"],
    ["address", "Endereço residencial", "Rua, número, cidade - Estado", undefined, true],
    ["desiredSalary", "Salário desejado", "Ex: R$ 8.000 / mês"],
];

const LINK_FIELDS: [TextField, string, string][] = [
    ["linkedinUrl", "URL do LinkedIn", "linkedin.com/in/seuperfil"],
    ["portfolio", "URL do portfólio", "seusite.com"],
    ["github", "URL do GitHub", "github.com/seuusuario"],
];

/**
 * `errors` usa o caminho completo do campo (`personalInfo.linkedinUrl`), o mesmo do
 * erro de validação do servidor, então o campo com problema fica contornado de vermelho.
 */
export function ResumePersonalDetailsSection({
    personalInfo,
    errors,
    isEditing = true,
    onChange,
    onUnlock,
}: {
    personalInfo: ResumeFormPersonalInfo;
    errors: Record<string, string>;
    isEditing?: boolean;
    onChange: (field: string, value: string) => void;
    onUnlock?: () => void;
}) {
    const frozen = !isEditing;
    const err = (field: string) => errors[`personalInfo.${field}`];

    const input = ([field, label, placeholder, type, wide]: [TextField, string, string, string?, boolean?]) => (
        <div key={field} style={wide ? { gridColumn: "1 / -1" } : undefined}>
            <label htmlFor={`pi-${field}`} style={labelStyle}>{label}</label>
            <input
                id={`pi-${field}`}
                type={type}
                value={personalInfo[field] ?? ""}
                onChange={(e) => onChange(field, e.target.value)}
                onClick={onUnlock}
                readOnly={frozen}
                aria-invalid={!!err(field)}
                style={inputStyle(!!err(field), frozen)}
                placeholder={placeholder}
            />
            {err(field) && <span style={errorStyle}>{err(field)}</span>}
        </div>
    );

    return (
        <section style={sectionStyle}>
            <h2 style={sectionTitle}>Dados pessoais</h2>
            <div className={gridTwoClass}>
                {TEXT_FIELDS.map(input)}

                <div>
                    <label htmlFor="pi-seniority" style={labelStyle}>Nível de Senioridade atual</label>
                    <select
                        id="pi-seniority"
                        value={personalInfo.seniority}
                        onChange={(e) => onChange("seniority", e.target.value)}
                        onClick={onUnlock}
                        disabled={frozen}
                        aria-invalid={!!err("seniority")}
                        style={{ ...inputStyle(!!err("seniority"), frozen), appearance: "none" }}
                    >
                        <option value="">Selecione...</option>
                        {seniorityOptions.map((s) => (
                            <option key={s} value={s}>{s}</option>
                        ))}
                    </select>
                    {err("seniority") && <span style={errorStyle}>{err("seniority")}</span>}
                </div>

                {LINK_FIELDS.map(([field, label, placeholder]) => input([field, label, placeholder]))}

                <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="pi-professionalSummary" style={labelStyle}>Resumo profissional</label>
                    <textarea
                        id="pi-professionalSummary"
                        value={personalInfo.professionalSummary}
                        onChange={(e) => onChange("professionalSummary", e.target.value)}
                        onClick={onUnlock}
                        readOnly={frozen}
                        maxLength={500}
                        rows={4}
                        aria-invalid={!!err("professionalSummary")}
                        style={{ ...inputStyle(!!err("professionalSummary"), frozen), resize: "vertical" }}
                        placeholder="Descreva sua experiência profissional resumidamente..."
                    />
                    {err("professionalSummary") && <span style={errorStyle}>{err("professionalSummary")}</span>}
                    <p style={{ textAlign: "right", fontSize: 12, color: "rgb(var(--c-slate-600))", margin: "4px 0 0" }}>
                        {personalInfo.professionalSummary.length}/500 caracteres
                    </p>
                </div>
            </div>
        </section>
    );
}
