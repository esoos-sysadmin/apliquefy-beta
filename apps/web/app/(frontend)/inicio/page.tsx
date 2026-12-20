"use client";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { ArrowRight, BarChart3, Check, Clock, Cloud, FileText, Lock, Megaphone } from "lucide-react";
import { useCampaigns } from "../../hooks/use-campaigns";
import { useResumes } from "../../hooks/use-resumes";
import { onboardingProgress, type OnboardingStep, type OnboardingStepId } from "../../lib/onboarding";

const HELP_URL = "https://apliquefy.featurebase.app/pt-BR/help";

interface StepCopy {
    title: string;
    doneDetail: string;
    doneHref: string;
    doneAction: string;
    description: string;
    lockedDescription: string;
    hints: { icon: React.ReactNode; text: string }[];
    cta: string;
    ctaHref: string;
}

export default function InicioPage() {
    const { user } = useUser();
    const { resumes, isLoading: loadingResumes } = useResumes();
    const { campaigns, isLoading: loadingCampaigns } = useCampaigns();

    const firstName = user?.firstName?.trim() || "";
    const greeting = firstName ? `Olá, ${firstName}` : "Olá";

    if (loadingResumes || loadingCampaigns) {
        return (
            <section className="mx-auto flex w-full max-w-5xl flex-col gap-6" aria-busy="true">
                <div className="h-28 animate-pulse rounded-2xl bg-overlay" />
                <div className="h-72 animate-pulse rounded-2xl bg-overlay" />
            </section>
        );
    }

    const progress = onboardingProgress(resumes, campaigns);
    const activeCount = campaigns.filter((c) => c.status === "active").length;
    const onlyResume = resumes.length === 1 ? resumes[0] : undefined;
    const onlyCampaign = campaigns.length === 1 ? campaigns[0] : undefined;

    const copy: Record<OnboardingStepId, StepCopy> = {
        resume: {
            title: "Seu currículo",
            doneDetail: onlyResume ? onlyResume.title : `${resumes.length} currículos`,
            doneHref: onlyResume ? `/curriculos/${onlyResume.id}` : "/curriculos",
            doneAction: onlyResume ? "Editar" : "Ver",
            description: "Importe o currículo que você já tem, em PDF ou DOCX, ou monte um aqui. A IA preenche para você.",
            lockedDescription: "",
            hints: [
                { icon: <Clock size={16} aria-hidden />, text: "Importando, leva menos de 1 minuto" },
            ],
            cta: "Adicionar meu currículo",
            ctaHref: "/curriculos/novo",
        },
        campaign: {
            title: "Crie sua campanha",
            doneDetail: onlyCampaign ? onlyCampaign.name : `${campaigns.length} campanhas`,
            doneHref: "/campanhas",
            doneAction: "Ver",
            description:
                "Diga que vagas você quer e onde procurar. A gente busca e se candidata por você, sem passar do limite por dia que você escolher.",
            lockedDescription: "Libera depois do currículo.",
            hints: [
                { icon: <Clock size={16} aria-hidden />, text: "Leva uns 3 minutos" },
                { icon: <Cloud size={16} aria-hidden />, text: "Pode rodar na nuvem, sem o computador ligado" },
            ],
            cta: "Criar minha campanha",
            ctaHref: "/campanhas/nova",
        },
        activate: {
            title: "Ative e acompanhe",
            doneDetail: activeCount === 1 ? "1 campanha ativa" : `${activeCount} campanhas ativas`,
            doneHref: "/campanhas",
            doneAction: "Ver",
            description: "Sua campanha está pausada. Ative e a Apliquefy começa a se candidatar. Avisamos quando algo precisar de você.",
            lockedDescription: "Liga a campanha e pronto. Avisamos quando algo precisar de você.",
            hints: [],
            cta: "Ativar minha campanha",
            ctaHref: "/campanhas",
        },
    };

    return (
        <section className="mx-auto flex w-full max-w-5xl flex-col gap-8 text-fg">
            <header className="flex flex-col gap-2.5">
                <p className="text-[15px] text-muted">{greeting}</p>
                <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">
                    {progress.complete ? "Tudo pronto. Suas candidaturas estão no automático" : "Vamos colocar suas candidaturas no automático"}
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
                    {progress.complete
                        ? "A Apliquefy procura vagas e se candidata por você todos os dias. Você só entra quando algo precisar de você."
                        : "São 3 passos, você faz uma vez só. Depois disso a Apliquefy procura vagas e se candidata por você todos os dias."}
                </p>
            </header>

            <div className="flex flex-wrap items-start gap-6">
                <section aria-label="Passos de configuração" className="flex min-w-0 flex-[999_1_520px] flex-col gap-3">
                    <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-semibold">{progress.doneCount} de 3 concluído</span>
                        <div
                            role="progressbar"
                            aria-label="Progresso da configuração"
                            aria-valuemin={0}
                            aria-valuemax={3}
                            aria-valuenow={progress.doneCount}
                            className="h-2 max-w-[280px] flex-1 overflow-hidden rounded-full bg-overlay"
                        >
                            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(progress.doneCount / 3) * 100}%` }} />
                        </div>
                    </div>

                    {progress.steps.map((step, index) => (
                        <StepCard key={step.id} step={step} number={index + 1} copy={copy[step.id]} />
                    ))}

                    {progress.complete && (
                        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <QuickLink href="/campanhas" icon={<Megaphone size={18} aria-hidden />} label="Campanhas" />
                            <QuickLink href="/relatorios" icon={<BarChart3 size={18} aria-hidden />} label="Relatórios" />
                            <QuickLink href="/curriculos" icon={<FileText size={18} aria-hidden />} label="Currículos" />
                        </div>
                    )}
                </section>

                <aside aria-label="Como funciona" className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
                    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                        <h2 className="text-base font-bold">Como a Apliquefy trabalha</h2>
                        {[
                            "Procura vagas que combinam com seus filtros.",
                            "Preenche e envia a candidatura com seu currículo.",
                            "Você só entra quando um site pedir verificação. A gente avisa no celular.",
                        ].map((text, i) => (
                            <div key={text} className="flex gap-3">
                                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-accent-soft text-[13px] font-bold text-accent-text">
                                    {i + 1}
                                </span>
                                <p className="text-sm leading-relaxed text-muted">{text}</p>
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-col gap-2 rounded-2xl border border-sky-500/20 bg-sky-500/10 p-5 text-sky-300">
                        <span className="text-sm font-semibold">Você só paga pelo que for enviado</span>
                        <span className="text-sm leading-relaxed">Candidatura que falhar devolve o crédito na hora.</span>
                    </div>
                    <a href={HELP_URL} target="_blank" rel="noopener noreferrer" className="px-1 py-2 text-sm font-semibold text-accent-text hover:underline">
                        Ficou com dúvida? Fale com a gente
                    </a>
                </aside>
            </div>
        </section>
    );
}

function StepCard({ step, number, copy }: { step: OnboardingStep; number: number; copy: StepCopy }) {
    if (step.state === "done") {
        return (
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-4 sm:px-6 sm:py-5">
                <div aria-hidden className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                    <Check size={20} strokeWidth={2.4} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[13px] font-semibold text-emerald-400">Passo {number} · Feito</span>
                    <span className="text-base font-semibold">{copy.title}</span>
                    <span className="truncate text-sm text-muted">{copy.doneDetail}</span>
                </div>
                <Link href={copy.doneHref} className="px-2 py-3 text-sm font-semibold text-accent-text hover:underline">
                    {copy.doneAction}
                </Link>
            </div>
        );
    }

    if (step.state === "locked") {
        return (
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-4 sm:px-6 sm:py-5">
                <div aria-hidden className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-overlay font-bold text-muted">
                    {number}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[13px] font-semibold text-muted">Passo {number} · Depois</span>
                    <span className="text-base font-semibold">{copy.title}</span>
                    <span className="text-sm text-muted">{copy.lockedDescription}</span>
                </div>
                <Lock size={20} className="flex-none text-muted" aria-label="Bloqueado até concluir o passo anterior" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-5 rounded-2xl border-2 border-accent bg-surface p-5 sm:p-6">
            <div className="flex gap-4">
                <div aria-hidden className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-accent font-bold text-white">
                    {number}
                </div>
                <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-semibold text-accent-text">Passo {number} · Agora</span>
                    <h2 className="text-[22px] font-bold leading-tight">{copy.title}</h2>
                    <p className="text-[15px] leading-relaxed text-muted">{copy.description}</p>
                </div>
            </div>
            {copy.hints.length > 0 && (
                <div className="flex flex-wrap gap-x-5 gap-y-2 sm:pl-[52px]">
                    {copy.hints.map((hint) => (
                        <span key={hint.text} className="flex items-center gap-1.5 text-sm">
                            <span className="text-muted">{hint.icon}</span>
                            {hint.text}
                        </span>
                    ))}
                </div>
            )}
            <div className="sm:pl-[52px]">
                <Link
                    href={copy.ctaHref}
                    className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-[10px] bg-accent px-6 text-base font-semibold text-white transition-colors hover:bg-accent-hover sm:w-auto"
                >
                    {copy.cta}
                    <ArrowRight size={18} aria-hidden />
                </Link>
            </div>
        </div>
    );
}

function QuickLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
    return (
        <Link
            href={href}
            className="flex h-14 items-center gap-3 rounded-2xl border border-line bg-surface px-4 text-[15px] font-semibold transition-colors hover:border-line-strong hover:bg-raised"
        >
            <span className="text-accent-text">{icon}</span>
            {label}
        </Link>
    );
}
