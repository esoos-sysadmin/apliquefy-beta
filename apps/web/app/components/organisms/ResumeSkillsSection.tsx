"use client";

import { useEffect, useRef, useState } from "react";
import { sectionStyle, sectionTitle } from "../../lib/constants/resume-styles";

export function ResumeSkillsSection({
    skills,
    isEditing = true,
    onAdd,
    onRemove,
}: {
    skills: string[];
    isEditing?: boolean;
    onAdd: (skill: string) => void;
    onRemove: (skill: string) => void;
}) {
    const [skillInput, setSkillInput] = useState("");
    // chips do 1º render não animam; o novo entra com scale-in e o removido sai com scale-out antes de sumir
    const known = useRef(skills.length);
    const [leaving, setLeaving] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => {
        known.current = skills.length;
    });
    useEffect(() => () => clearTimeout(timer.current), []); // não chama onRemove depois de desmontar

    function removeSkill(skill: string) {
        if (leaving !== null) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onRemove(skill);
        setLeaving(skill);
        timer.current = setTimeout(() => {
            setLeaving(null);
            onRemove(skill);
        }, 150);
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "Enter" && skillInput.trim()) {
            e.preventDefault();
            onAdd(skillInput.trim());
            setSkillInput("");
        }
    }

    return (
        <section style={sectionStyle}>
            <h2 style={sectionTitle}>Habilidades</h2>

            {isEditing && (
                <div className="max-sm:min-h-[44px]" style={{ display: "flex", alignItems: "center", gap: 8, background: "rgb(var(--c-raised))", borderRadius: 8, padding: "8px 12px", marginBottom: 12 }}>
                    <span style={{ color: "rgb(var(--c-slate-600))" }}>🔍</span>
                    <input
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Digite uma habilidade e pressione Enter (ex.: JavaScript)"
                        className="min-w-0 max-sm:!text-base" style={{ background: "transparent", border: "none", outline: "none", color: "rgb(var(--c-fg))", flex: 1, fontSize: 14 }}
                    />
                </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {skills.map((skill, i) => (
                    <span key={skill} className={`max-w-full break-words ${leaving === skill ? "animate-scale-out" : i >= known.current ? "animate-scale-in" : ""}`} style={{ background: "rgb(var(--c-accent-soft))", color: "rgb(var(--c-accent-text))", borderRadius: 99, padding: "4px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                        {skill}
                        {isEditing && (
                            <button
                                type="button"
                                aria-label={`Remover ${skill}`}
                                onClick={() => removeSkill(skill)}
                                className="max-sm:relative max-sm:-my-3 max-sm:-mr-3 max-sm:flex max-sm:h-11 max-sm:w-11 max-sm:items-center max-sm:justify-center"
                                style={{ background: "none", border: "none", color: "rgb(var(--c-accent-text))", cursor: "pointer", fontSize: 14, padding: 0, lineHeight: 1 }}
                            >
                                ×
                            </button>
                        )}
                    </span>
                ))}
                {skills.length === 0 && (
                    <p style={{ color: "rgb(var(--c-slate-600))", fontSize: 14 }}>Nenhuma habilidade adicionada.</p>
                )}
            </div>
        </section>
    );
}
