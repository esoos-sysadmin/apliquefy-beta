"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { TagInput } from "../atoms/TagInput";
import { atsOptions, atsSeniorityOptions, atsWorkModelOptions } from "../../lib/constants/campaign-options";
import type { Seniority, WorkModel } from "../../types/campaign";

type AtsValue = (typeof atsOptions)[number]["value"];

const workModelOptions: { label: string; value: WorkModel }[] = [...atsWorkModelOptions];
const seniorityOptions: { label: string; value: Seniority }[] = [...atsSeniorityOptions];

export interface AtsFormValues {
    searchTerms: string[];
    location: string[];
    workModels: WorkModel[];
    seniorities: Seniority[];
    excludeTerms: string[];
    atsAllowlist: AtsValue[];
    fitMinScore: string;
    consent: boolean;
}

// Passo "Que vagas" da campanha na nuvem (§6.4). Nota mínima e consentimento ficam no passo 4.
export function AtsParametersForm({
    values,
    onChange,
}: {
    values: AtsFormValues;
    onChange: <K extends keyof AtsFormValues>(field: K, value: AtsFormValues[K]) => void;
}) {
    // "Mais filtros": abre sozinho se já há algo preenchido (ex.: voltou do passo seguinte)
    const [moreOpen, setMoreOpen] = useState(values.excludeTerms.length > 0 || values.atsAllowlist.length > 0);

    function toggle<T extends string>(list: T[], value: T) {
        return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    }

    function chips<T extends string>(options: { label: string; value: T }[], selected: T[], onToggle: (value: T) => void) {
        return (
            <div className="flex flex-wrap gap-2">
                {options.map((option) => {
                    const on = selected.includes(option.value);
                    return (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onToggle(option.value)}
                            className={`min-h-[44px] rounded-full border px-4 py-2 text-sm transition-colors duration-base ease-motion ${
                                on ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong text-muted hover:border-accent"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
                <label className="block space-y-2">
                    <span className="text-sm font-semibold text-fg">
                        Cargos ou palavras-chave <span className="text-rose-500">*</span>
                    </span>
                    <TagInput
                        tags={values.searchTerms}
                        onChange={(tags) => onChange("searchTerms", tags)}
                        placeholder="Digite e aperte Enter"
                    />
                    <span className="block text-xs text-muted">Use o nome do cargo como aparece nas vagas.</span>
                </label>
                <label className="block space-y-2">
                    <span className="text-sm font-semibold text-fg">
                        Cidade ou estado <span className="font-normal text-muted">(opcional)</span>
                    </span>
                    <TagInput tags={values.location} onChange={(tags) => onChange("location", tags)} placeholder="Ex.: Recife, PE" />
                </label>
            </div>

            <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold text-fg">Modelo de trabalho</legend>
                {chips(workModelOptions, values.workModels, (v) => onChange("workModels", toggle(values.workModels, v)))}
            </fieldset>

            <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold text-fg">Nível da vaga</legend>
                {chips(seniorityOptions, values.seniorities, (v) => onChange("seniorities", toggle(values.seniorities, v)))}
            </fieldset>

            <div className="rounded-xl border border-dashed border-line-strong bg-sunken">
                <button
                    type="button"
                    aria-expanded={moreOpen}
                    aria-controls="ats-more-filters"
                    onClick={() => setMoreOpen((o) => !o)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                    <span>
                        <span className="block text-sm font-semibold text-fg">Mais filtros</span>
                        <span className="block text-xs text-muted">Excluir vagas com certas palavras, escolher sites específicos</span>
                    </span>
                    <ChevronDown size={20} className={`shrink-0 text-muted transition-transform duration-base ease-motion ${moreOpen ? "rotate-180" : ""}`} />
                </button>
                <div id="ats-more-filters" className="collapsible" data-open={moreOpen}>
                <div>
                <div className="space-y-6 border-t border-line px-4 py-4">
                    <label className="block space-y-2">
                        <span className="text-sm font-semibold text-fg">
                            Excluir vagas com <span className="font-normal text-muted">(palavras no título)</span>
                        </span>
                        <TagInput tags={values.excludeTerms} onChange={(tags) => onChange("excludeTerms", tags)} placeholder="ex.: vendas, PJ" />
                    </label>
                    <fieldset className="space-y-2">
                        <legend className="mb-2 text-sm font-semibold text-fg">
                            Sites permitidos <span className="font-normal text-muted">(nenhum marcado = todos)</span>
                        </legend>
                        {chips([...atsOptions], values.atsAllowlist, (v) => onChange("atsAllowlist", toggle(values.atsAllowlist, v)))}
                    </fieldset>
                </div>
                </div>
                </div>
            </div>
        </div>
    );
}
