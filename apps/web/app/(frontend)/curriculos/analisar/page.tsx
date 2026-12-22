"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, ChevronRight, Copy, FileText, Loader2, Pencil, Save, ShieldCheck, Sparkles, ThumbsUp } from "lucide-react";
import { useResumes } from "../../../hooks/use-resumes";
import { useCredits } from "../../../hooks/use-credits";
import { applySuggestions } from "../../../lib/helpers/resume";
import { RESUME_ANALYSIS_COST } from "../../../lib/constants/credits";
import { resumeLanguageLabels, resumeTemplateLabels } from "../../../lib/constants/resume-form";
import { toast } from "../../../lib/toast";
import type { Resume, ResumeAnalysis } from "../../../types/resume";

// Passos da tela "analisando": só visuais (a API devolve tudo de uma vez), avançam por tempo.
const ANALYZING_STEPS = [
    { title: "Lendo o currículo", detail: "Identificando as seções e o conteúdo de cada uma" },
    { title: "Avaliando clareza, resultados e palavras-chave", detail: "Comparando com o cargo do currículo" },
    { title: "Escrevendo sugestões", detail: "Cada uma com o trecho atual e a versão melhorada" },
];
const STEP_DELAYS_MS = [4000, 14000];

const card = "rounded-2xl border border-line bg-surface p-5 sm:p-6";

function StepBadge({ n }: { n: number }) {
    return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
            {n}
        </span>
    );
}

function PageHeader() {
    return (
        <>
            <nav aria-label="Você está em" className="flex items-center gap-1.5 text-sm text-muted">
                <Link href="/curriculos" className="flex min-h-8 items-center transition-colors hover:text-fg">Currículos</Link>
                <ChevronRight size={14} aria-hidden />
                <span aria-current="page" className="font-semibold text-fg">Analisar com IA</span>
            </nav>
            <div className="flex items-center gap-4">
                <div aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                    <Sparkles size={24} />
                </div>
                <div className="min-w-0">
                    <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">Analisar currículo com IA</h1>
                    <p className="mt-1 text-sm text-muted sm:text-base">Receba sugestões prontas e escolha quais entram no seu currículo.</p>
                </div>
            </div>
        </>
    );
}

function ResumeOption({ resume, selected, onSelect }: { resume: Resume; selected: boolean; onSelect: () => void }) {
    const details = [resume.language && resumeLanguageLabels[resume.language], resume.template && resumeTemplateLabels[resume.template]]
        .filter(Boolean)
        .join(" · ");
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onSelect}
            className={`flex w-full items-center gap-3.5 rounded-2xl border-2 bg-surface p-3.5 text-left transition-colors duration-base ease-motion focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-4 ${
                selected ? "border-accent ring-4 ring-accent-soft" : "border-line hover:border-line-strong"
            }`}
        >
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <FileText size={22} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-fg">{resume.title}</span>
                {details && <span className="mt-0.5 block text-[13px] text-muted">{details}</span>}
            </span>
            <span
                aria-hidden
                className={`h-[22px] w-[22px] shrink-0 rounded-full border-2 bg-surface ${selected ? "border-[7px] border-accent" : "border-line-strong"}`}
            />
        </button>
    );
}

const BENEFITS = [
    { icon: ThumbsUp, title: "Avaliação geral", text: "Um resumo do que está bom e do que mais pesa no currículo." },
    { icon: Pencil, title: "Sugestões já escritas", text: "O trecho de hoje e como ele pode ficar, lado a lado." },
    { icon: Check, title: "Você decide o que entra", text: "Aplique no currículo ou salve uma cópia revisada." },
];

function AnalyzeResumeInner() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { resumes, isLoading, analyzeResume, updateResume, createResume } = useResumes();
    const { balance, error: balanceError, refetch: refetchBalance, updateBalance } = useCredits();

    const credits = balance?.balance ?? null;
    const insufficient = credits !== null && credits < RESUME_ANALYSIS_COST;

    const [selectedId, setSelectedId] = useState("");
    const [analyzing, setAnalyzing] = useState(false);
    const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);
    const [chosen, setChosen] = useState<Set<string>>(new Set());
    const [section, setSection] = useState<string | null>(null);
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState<"update" | "copy" | null>(null);

    // preseleciona pelo ?resume=<id> ou pelo primeiro currículo disponível
    useEffect(() => {
        if (selectedId || resumes.length === 0) return;
        const fromQuery = searchParams.get("resume");
        setSelectedId(fromQuery && resumes.some((r) => r.id === fromQuery) ? fromQuery : (resumes[0]?.id ?? ""));
    }, [resumes, searchParams, selectedId]);

    // avança os passos da tela "analisando"
    useEffect(() => {
        if (!analyzing) return;
        setStep(0);
        const timers = STEP_DELAYS_MS.map((ms, i) => setTimeout(() => setStep(i + 1), ms));
        return () => timers.forEach(clearTimeout);
    }, [analyzing]);

    const selectedResume = useMemo(() => resumes.find((r) => r.id === selectedId) ?? null, [resumes, selectedId]);

    function resetAnalysis() {
        setAnalysis(null);
        setChosen(new Set());
        setSection(null);
    }

    async function handleAnalyze() {
        if (!selectedId) return;
        resetAnalysis();
        setAnalyzing(true);
        try {
            const result = await analyzeResume(selectedId);
            setAnalysis(result);
            setChosen(new Set(result.suggestions.map((s) => s.id))); // todos marcados por padrão
            if (typeof result.newBalance === "number") updateBalance(result.newBalance);
            toast.success(`Análise concluída · -${result.creditsDebited ?? RESUME_ANALYSIS_COST} créditos`);
        } catch {
            // erro já exibido via toast pelo hook (inclui "créditos insuficientes"); volta à escolha
        } finally {
            setAnalyzing(false);
        }
    }

    function toggle(id: string) {
        setChosen((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    const total = analysis?.suggestions.length ?? 0;
    const allSelected = total > 0 && chosen.size === total;

    function toggleAll() {
        if (!analysis) return;
        setChosen(allSelected ? new Set() : new Set(analysis.suggestions.map((s) => s.id)));
    }

    async function handleSave(mode: "update" | "copy") {
        if (!selectedResume || !analysis) return;
        const picked = analysis.suggestions.filter((s) => chosen.has(s.id));
        const payload = applySuggestions(selectedResume, picked);
        setSaving(mode);
        try {
            if (mode === "update") {
                await updateResume(selectedResume.id, payload);
                router.push(`/curriculos/${selectedResume.id}`); // visualizar
            } else {
                await createResume({ ...payload, title: `${payload.title} (revisado)` });
                router.push("/curriculos");
            }
        } catch {
            // erro já exibido via toast pelo hook
        } finally {
            setSaving(null);
        }
    }

    // ── Estado 3: resultado ──────────────────────────────────────────────
    if (analysis) {
        // a IA não devolve prioridade: o filtro usa a seção de cada sugestão
        const sections = [...new Set(analysis.suggestions.map((s) => s.section))];
        const shown = section ? analysis.suggestions.filter((s) => s.section === section) : analysis.suggestions;
        const chip = (active: boolean) =>
            `inline-flex h-10 items-center rounded-full border px-3.5 text-sm transition-colors ${
                active ? "border-fg bg-fg font-semibold text-canvas" : "border-line-strong bg-surface font-medium text-fg hover:border-accent/50"
            }`;

        return (
            <section key="result" className="mx-auto flex w-full max-w-4xl animate-slide-up flex-col gap-5 text-fg sm:gap-6">
                <nav aria-label="Você está em" className="flex items-center gap-1.5 text-sm text-muted">
                    <Link href="/curriculos" className="flex min-h-8 items-center transition-colors hover:text-fg">Currículos</Link>
                    <ChevronRight size={14} aria-hidden />
                    <span aria-current="page" className="font-semibold text-fg">Analisar com IA</span>
                </nav>

                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight sm:text-3xl">{selectedResume?.title}</h1>
                            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-300">
                                <Check size={12} strokeWidth={3} />
                                Analisado agora
                            </span>
                        </div>
                        <p className="mt-1.5 text-sm text-muted">
                            {analysis.creditsDebited ?? RESUME_ANALYSIS_COST} créditos usados
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={resetAnalysis}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-semibold text-fg transition hover:border-accent/50 hover:bg-raised"
                    >
                        <Sparkles size={15} />
                        Analisar outro
                    </button>
                </div>

                <div className="rounded-2xl border border-accent/30 bg-accent-soft p-5 sm:p-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-text">Avaliação geral</p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg sm:text-base">{analysis.overallFeedback}</p>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-bold">Sugestões</h2>
                        <p className="mt-1 text-sm text-muted">Marque as que quer aplicar. Todas já vêm marcadas.</p>
                    </div>
                    {total > 0 && (
                        <button type="button" onClick={toggleAll} className="min-h-10 text-sm font-semibold text-accent-text transition hover:text-accent-hover">
                            {allSelected ? "Desmarcar todas" : "Marcar todas"}
                        </button>
                    )}
                </div>

                {sections.length > 1 && (
                    <div role="toolbar" aria-label="Filtrar sugestões por seção" className="flex flex-wrap gap-2">
                        <button type="button" aria-pressed={section === null} onClick={() => setSection(null)} className={chip(section === null)}>
                            Todas ({total})
                        </button>
                        {sections.map((name) => (
                            <button key={name} type="button" aria-pressed={section === name} onClick={() => setSection(name)} className={chip(section === name)}>
                                {name} ({analysis.suggestions.filter((s) => s.section === name).length})
                            </button>
                        ))}
                    </div>
                )}

                {total === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center text-sm text-muted">
                        A IA não encontrou ajustes relevantes — seu currículo já está bem estruturado.
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        {shown.map((s, i) => {
                            const suggested = Array.isArray(s.suggestedValue) ? s.suggestedValue.join(", ") : s.suggestedValue;
                            const active = chosen.has(s.id);
                            return (
                                <article
                                    key={s.id}
                                    style={{ "--i": Math.min(i, 6) } as CSSProperties}
                                    className={`animate-slide-up overflow-hidden rounded-2xl border-2 bg-surface transition-colors duration-base ${active ? "border-accent ring-4 ring-accent-soft" : "border-line"}`}
                                >
                                    <div className="flex gap-3 p-4 sm:p-5">
                                        <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={active}
                                            aria-label={`Aplicar: ${s.title}`}
                                            onClick={() => toggle(s.id)}
                                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                                active ? "border-accent bg-accent" : "border-line-strong bg-surface"
                                            }`}
                                        >
                                            {active && <Check size={16} strokeWidth={3} className="animate-pop" />}
                                        </button>
                                        <div className="min-w-0 flex-1">
                                            <span className="inline-flex h-6 items-center rounded-full bg-overlay px-2.5 text-xs font-semibold text-muted">{s.section}</span>
                                            <h3 className="mt-1.5 text-base font-bold text-fg">{s.title}</h3>
                                            <p className="mt-1 text-sm text-muted">{s.rationale}</p>
                                        </div>
                                    </div>
                                    <div className="grid gap-2 border-t border-line bg-sunken p-4 sm:p-5 md:grid-cols-[1fr_auto_1fr] md:items-stretch md:gap-3">
                                        <div className="min-w-0 rounded-xl border border-line bg-surface p-3.5">
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Atual</span>
                                            <p className={`mt-1 break-words text-sm ${s.currentValue ? "text-fg" : "italic text-muted"}`}>
                                                {s.currentValue || "Não consta hoje no currículo"}
                                            </p>
                                        </div>
                                        <div aria-hidden className="flex items-center justify-center text-muted">
                                            <ArrowRight size={18} className="rotate-90 md:rotate-0" />
                                        </div>
                                        <div className="min-w-0 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                                                <Sparkles size={11} />
                                                Sugestão
                                            </span>
                                            <p className="mt-1 break-words text-sm text-fg">{suggested}</p>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                <div className="sticky bottom-[4.5rem] z-10 flex flex-col gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur sm:bottom-4 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-fg">{chosen.size} de {total} sugestões selecionadas</p>
                        <p className="hidden text-xs text-muted sm:block">O currículo original só muda se você aplicar.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 md:flex">
                        <button
                            type="button"
                            onClick={() => handleSave("copy")}
                            disabled={chosen.size === 0 || saving !== null}
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong px-4 text-sm font-semibold text-fg transition hover:border-accent/50 hover:bg-raised disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Copy size={15} />
                            {saving === "copy" ? "Salvando..." : <>Salvar <span className="hidden sm:inline">como cópia revisada</span><span className="sm:hidden">cópia</span></>}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSave("update")}
                            disabled={chosen.size === 0 || saving !== null}
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Save size={15} />
                            {saving === "update" ? "Salvando..." : chosen.size === 0 ? "Selecione uma sugestão" : `Aplicar ${chosen.size} no currículo`}
                        </button>
                    </div>
                </div>
            </section>
        );
    }

    // ── Estado 2: analisando ─────────────────────────────────────────────
    if (analyzing) {
        return (
            <section key="analyzing" className="mx-auto flex w-full max-w-6xl animate-fade-in flex-col gap-5 text-fg sm:gap-6">
                <PageHeader />
                <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
                    <div role="status" aria-live="polite" className={`${card} flex flex-col gap-5`}>
                        <div className="flex items-center gap-4">
                            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                                <Sparkles size={24} className="animate-pulse" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="break-words text-lg font-bold sm:text-xl">Analisando {selectedResume?.title}</h2>
                                <p className="mt-1 text-sm text-muted">Leva uns 30 segundos. Não feche esta aba até terminar.</p>
                            </div>
                        </div>
                        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-overlay">
                            {/* os passos são por tempo (a API devolve tudo de uma vez): a barra acompanha o passo atual */}
                            <div
                                className="h-full rounded-full bg-accent transition-[width] duration-slow ease-motion"
                                style={{ width: `${((step + 1) / (ANALYZING_STEPS.length + 1)) * 100}%` }}
                            />
                        </div>
                        <ol className="flex flex-col gap-4">
                            {ANALYZING_STEPS.map((s, i) => {
                                const done = i < step;
                                const current = i === step;
                                return (
                                    <li key={s.title} className={`flex items-start gap-3 transition-opacity duration-base ease-motion ${!done && !current ? "opacity-50" : ""}`}>
                                        <span
                                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-base ease-motion ${
                                                done ? "bg-emerald-500 text-white" : current ? "border-2 border-accent text-accent" : "border-2 border-line-strong"
                                            }`}
                                        >
                                            {done ? <Check size={14} strokeWidth={3} className="animate-pop" /> : current ? <Loader2 size={13} className="animate-spin" /> : null}
                                        </span>
                                        <span className="flex min-w-0 flex-col">
                                            <span className="text-[15px] font-semibold text-fg">{s.title}</span>
                                            <span className="text-[13px] text-muted">{s.detail}</span>
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                        <p className="border-t border-line pt-4 text-[13px] text-muted">
                            Os {RESUME_ANALYSIS_COST} créditos só são cobrados se a análise der certo.
                        </p>
                    </div>

                    <div className={`${card} flex flex-col gap-4`}>
                        <span className="text-sm font-semibold text-muted">Suas sugestões vão aparecer aqui</span>
                        {[0, 1].map((i) => (
                            <div key={i} aria-hidden className="flex animate-pulse flex-col gap-2.5 rounded-xl border border-line bg-sunken p-4">
                                <div className="flex gap-2">
                                    <div className="h-5 w-16 rounded-full bg-overlay" />
                                    <div className="h-5 w-24 rounded-full bg-overlay" />
                                </div>
                                <div className="h-3 w-full rounded bg-overlay" />
                                <div className="h-3 w-5/6 rounded bg-overlay" />
                                <div className="h-3 w-2/3 rounded bg-overlay" />
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        );
    }

    // ── Estado 1: escolher ───────────────────────────────────────────────
    const afterBalance = credits !== null ? credits - RESUME_ANALYSIS_COST : null;
    return (
        <section key="choose" className="mx-auto flex w-full max-w-6xl animate-fade-in flex-col gap-5 text-fg sm:gap-6">
            <PageHeader />

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
                <div className="flex flex-col gap-4">
                    <div className={`${card} flex flex-col gap-4`}>
                        <div className="flex items-center gap-2.5">
                            <StepBadge n={1} />
                            <h2 className="text-lg font-bold">Qual currículo?</h2>
                        </div>
                        {isLoading ? (
                            <div role="status" aria-label="Carregando currículos" className="flex flex-col gap-2.5">
                                {[0, 1].map((i) => (
                                    <div key={i} aria-hidden className="flex h-[72px] animate-pulse items-center gap-3.5 rounded-2xl border-2 border-line bg-sunken p-3.5 sm:p-4">
                                        <div className="h-11 w-11 shrink-0 rounded-xl bg-overlay" />
                                        <div className="flex flex-1 flex-col gap-2">
                                            <div className="h-3.5 w-1/2 rounded bg-overlay" />
                                            <div className="h-3 w-1/3 rounded bg-overlay" />
                                        </div>
                                        <div className="h-[22px] w-[22px] shrink-0 rounded-full bg-overlay" />
                                    </div>
                                ))}
                            </div>
                        ) : resumes.length === 0 ? (
                            <div className="flex h-14 items-center rounded-xl border border-line-strong bg-sunken px-4 text-sm text-muted">
                                Nenhum currículo —{" "}
                                <Link href="/curriculos/novo" className="ml-1 font-semibold text-accent-text hover:text-accent-hover">crie um primeiro</Link>
                            </div>
                        ) : (
                            <div role="radiogroup" aria-label="Currículo" className="flex animate-fade-in flex-col gap-2.5">
                                {resumes.map((r) => (
                                    <ResumeOption key={r.id} resume={r} selected={r.id === selectedId} onSelect={() => setSelectedId(r.id)} />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className={`${card} flex flex-col gap-3`}>
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="min-w-0 flex-1 basis-60">
                                <p className="text-sm text-muted">
                                    Custo da análise <span className="ml-1.5 font-bold text-fg">{RESUME_ANALYSIS_COST} créditos</span>
                                </p>
                                <p className="mt-1 text-[13px] text-muted">
                                    Você tem {credits ?? "—"}.{afterBalance !== null && !insufficient && <> Depois da análise: {afterBalance}.</>}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleAnalyze}
                                disabled={!selectedId || credits === null || insufficient}
                                title={insufficient ? "Créditos insuficientes" : undefined}
                                className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-base font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                            >
                                <Sparkles size={18} />
                                Analisar · {RESUME_ANALYSIS_COST} créditos
                            </button>
                        </div>
                        {credits === null && (
                            <p className="text-xs text-amber-300" role={balanceError ? "alert" : "status"}>
                                {balanceError ? (
                                    <>
                                        Não foi possível carregar seu saldo.{" "}
                                        <button type="button" onClick={() => void refetchBalance()} className="font-semibold underline hover:text-amber-200">
                                            Tentar de novo
                                        </button>
                                    </>
                                ) : (
                                    "Carregando seu saldo..."
                                )}
                            </p>
                        )}
                        {insufficient && (
                            <p className="text-xs text-amber-300">
                                Você tem {credits} créditos e a análise custa {RESUME_ANALYSIS_COST}.{" "}
                                <Link href="/assinatura" className="font-semibold underline hover:text-amber-200">Adicionar créditos</Link>
                            </p>
                        )}
                        <p className="flex items-center gap-2 text-[13px] text-muted">
                            <ShieldCheck size={16} className="shrink-0 text-emerald-400" />
                            Se a análise der erro, você não paga nada.
                        </p>
                    </div>
                </div>

                <div className={`${card} flex flex-col gap-4`}>
                    <h2 className="text-base font-bold">O que você recebe</h2>
                    {BENEFITS.map(({ icon: Icon, title, text }) => (
                        <div key={title} className="flex items-start gap-3">
                            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft text-accent-text">
                                <Icon size={18} />
                            </span>
                            <span className="flex min-w-0 flex-col">
                                <span className="text-[15px] font-semibold text-fg">{title}</span>
                                <span className="text-[13px] text-muted">{text}</span>
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default function AnalyzeResumePage() {
    return (
        <Suspense fallback={null}>
            <AnalyzeResumeInner />
        </Suspense>
    );
}
