"use client";

import { Trash2 } from "lucide-react";
import { itemMotion, useListMotion } from "../../hooks/use-list-motion";
import { inputStyle, sectionStyle, sectionTitle, labelStyle, gridTwoClass, errorStyle, addButtonStyle, addButtonClass, removeButtonStyle, sectionHeaderClass, itemCardClass } from "../../lib/constants/resume-styles";
import { MonthYearPicker } from "../molecules/MonthYearPicker";
import type { ResumeFormExperience } from "../../types/resume-form";

export function ResumeWorkExperienceSection({
    experience,
    errors = {},
    isEditing = true,
    onChange,
    onAdd,
    onRemove,
    onUnlock,
}: {
    experience: ResumeFormExperience[];
    /** chave = caminho completo do campo, ex.: `experience.0.jobArea` (mesmo formato do erro do servidor) */
    errors?: Record<string, string>;
    isEditing?: boolean;
    onChange: (index: number, field: string, value: string | boolean) => void;
    onAdd: () => void;
    onRemove: (index: number) => void;
    onUnlock?: () => void;
}) {
    const frozen = !isEditing;
    const motion = useListMotion(experience.length, onRemove);
    const err = (i: number, field: string) => errors[`experience.${i}.${field}`];

    return (
        <section style={sectionStyle}>
            <div className={sectionHeaderClass}>
                <h2 style={{ ...sectionTitle, marginBottom: 0 }}>Experiência profissional</h2>
                {isEditing && (
                    <button type="button" onClick={onAdd} style={addButtonStyle} className={addButtonClass}>
                        + Adicionar experiência
                    </button>
                )}
            </div>

            {experience.length === 0 && (
                <p style={{ color: "rgb(var(--c-slate-600))", fontSize: 14, textAlign: "center", padding: "24px 0" }}>
                    Nenhuma experiência adicionada ainda.
                </p>
            )}

            {experience.map((exp, i) => (
                <div key={i} className={itemMotion.wrap} data-open={!motion.isRemoving(i)}>
                <div className={`${itemCardClass} ${motion.isNew(i) ? itemMotion.enter : ""} ${motion.isRemoving(i) ? itemMotion.exit : ""}`}>
                    {isEditing && (
                        <div className="mb-2 flex justify-end">
                            <button type="button" onClick={() => motion.remove(i)} style={removeButtonStyle} className="inline-flex min-h-[44px] items-center gap-1.5 px-2 sm:min-h-0 sm:px-0">
                                <Trash2 size={16} className="sm:hidden" /> Remover
                            </button>
                        </div>
                    )}
                    <div className={gridTwoClass}>
                        <div>
                            <label style={labelStyle}>Empresa</label>
                            <input value={exp.companyName} onChange={(e) => onChange(i, "companyName", e.target.value)} onClick={onUnlock} readOnly={frozen} style={inputStyle(!!err(i, "companyName"), frozen)} placeholder="Nome da empresa" />
                            {err(i, "companyName") && <span style={errorStyle}>{err(i, "companyName")}</span>}
                        </div>
                        <div>
                            <label style={labelStyle}>Área de atuação *</label>
                            <input value={exp.jobArea} onChange={(e) => onChange(i, "jobArea", e.target.value)} onClick={onUnlock} readOnly={frozen} style={inputStyle(!!err(i, "jobArea"), frozen)} placeholder="Ex: Tecnologia" />
                            {err(i, "jobArea") && <span style={errorStyle}>{err(i, "jobArea")}</span>}
                        </div>
                        <div>
                            <label style={labelStyle}>Tipo de contrato</label>
                            <input value={exp.jobType} onChange={(e) => onChange(i, "jobType", e.target.value)} onClick={onUnlock} readOnly={frozen} style={inputStyle(!!err(i, "jobType"), frozen)} placeholder="Ex: CLT, PJ" />
                            {err(i, "jobType") && <span style={errorStyle}>{err(i, "jobType")}</span>}
                        </div>
                        {/* celular: início/término lado a lado; sm:contents devolve cada data à grade do desktop */}
                        <div className="col-span-full grid grid-cols-2 gap-2 sm:contents">
                        <div className="min-w-0">
                            <label style={labelStyle}>Data de início</label>
                            <MonthYearPicker
                                value={exp.jobStartDate}
                                onChange={(v) => onChange(i, "jobStartDate", v)}
                                hasError={!!err(i, "jobStartDate")}
                                onOpen={onUnlock}
                                readOnly={frozen}
                            />
                            {err(i, "jobStartDate") && <span style={errorStyle}>{err(i, "jobStartDate")}</span>}
                        </div>
                        <div className="min-w-0">
                            <label style={labelStyle}>Data de término</label>
                            <MonthYearPicker
                                value={exp.jobEndDate}
                                onChange={(v) => onChange(i, "jobEndDate", v)}
                                hasError={!!err(i, "jobEndDate")}
                                onOpen={onUnlock}
                                readOnly={frozen}
                                disabled={exp.isActualJob}
                                placeholder={exp.isActualJob ? "Atual" : "Selecione mês e ano"}
                            />
                            {err(i, "jobEndDate") && <span style={errorStyle}>{err(i, "jobEndDate")}</span>}
                        </div>
                        </div>
                        {isEditing && (
                            <div className="flex items-center gap-2 sm:pt-6">
                                <input
                                    type="checkbox"
                                    id={`current-${i}`}
                                    checked={exp.isActualJob}
                                    onChange={(e) => onChange(i, "isActualJob", e.target.checked)}
                                />
                                <label htmlFor={`current-${i}`} className="max-sm:flex-1 max-sm:py-3" style={{ fontSize: 13, color: "rgb(var(--c-slate-300))", cursor: "pointer" }}>
                                    Emprego atual
                                </label>
                            </div>
                        )}
                        <div style={{ gridColumn: "1 / -1" }}>
                            <label style={labelStyle}>Descrição das atividades</label>
                            <textarea
                                value={exp.description}
                                onChange={(e) => onChange(i, "description", e.target.value)}
                                onClick={onUnlock}
                                readOnly={frozen}
                                rows={3}
                                style={{ ...inputStyle(!!err(i, "description"), frozen), resize: "vertical" }}
                                placeholder="Descreva suas principais atividades..."
                            />
                            {err(i, "description") && <span style={errorStyle}>{err(i, "description")}</span>}
                        </div>
                    </div>
                </div>
                </div>
            ))}
        </section>
    );
}
