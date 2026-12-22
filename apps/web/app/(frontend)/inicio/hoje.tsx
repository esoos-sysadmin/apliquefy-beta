"use client";

// Início com campanha rodando (canva "Hoje"): progresso do dia, últimas candidaturas,
// a campanha ativa e os totais. O "precisa de você" já vem do NeedsUserBanner do layout.

import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Check, Clock, Cloud, Minus, Pause, Plus, X } from "lucide-react";
import { useApplicationMetrics } from "../../hooks/use-application-metrics";
import { useCampaigns } from "../../hooks/use-campaigns";
import type { ApplicationHistoryItem, ApplicationStatus } from "../../types/job";
import type { Campaign } from "../../types/campaign";

const STATUS: Record<ApplicationStatus, { label: string; icon: React.ReactNode; className: string }> = {
    applied: { label: "Enviada", icon: <Check size={14} strokeWidth={2.6} />, className: "bg-emerald-500/15 text-emerald-400" },
    needs_user: { label: "Precisa de você", icon: <Clock size={14} />, className: "bg-orange-500/15 text-orange-400" },
    pending: { label: "Na fila", icon: <Clock size={14} />, className: "bg-sky-500/10 text-sky-300" },
    skipped: { label: "Ignorada", icon: <Minus size={14} />, className: "bg-overlay text-muted" },
    failed: { label: "Falhou", icon: <X size={14} />, className: "bg-rose-500/15 text-rose-400" },
};

const PLATFORM = { ats: "Sites de empresas · na nuvem", linkedin: "LinkedIn · app no computador", infojobs: "InfoJobs · app no computador" };

function ago(iso: string | null) {
    if (!iso) return "";
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
    return `há ${Math.round(min / (24 * 60))} d`;
}

function detail(a: ApplicationHistoryItem) {
    const company = a.companyName ?? "Empresa";
    if (a.status === "failed") return `${company} · crédito devolvido`;
    if (a.status === "skipped" && a.reason) return `${company} · pulada: ${a.reason}`;
    return `${company} · ${ago(a.appliedAt ?? a.createdAt)}`;
}

export function HojeView({ greeting, campaigns }: { greeting: string; campaigns: Campaign[] }) {
    const { metrics, isLoading, error, refetch } = useApplicationMetrics("all", 1);
    const { pauseCampaign } = useCampaigns();
    const active = campaigns.filter((c) => c.status === "active");
    const used = metrics.dailyUsage.reduce((n, d) => n + d.used, 0);
    const limit = metrics.dailyUsage.reduce((n, d) => n + d.limit, 0);
    const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const week = metrics.timeline.slice(-7).reduce((n, d) => n + d.count, 0);
    const today = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

    return (
        <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 text-fg">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-2">
                    <p className="text-[15px] text-muted first-letter:uppercase">
                        {greeting} · {today}
                    </p>
                    <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[32px]">
                        {active.length > 1 ? "Suas campanhas estão trabalhando por você" : "Sua campanha está trabalhando por você"}
                    </h1>
                </div>
                <Link
                    href="/campanhas/nova"
                    className="flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-[15px] font-semibold hover:bg-sunken"
                >
                    <Plus size={18} aria-hidden /> Nova campanha
                </Link>
            </header>

            <div className="flex flex-wrap items-start gap-6">
                <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-6">
                    <section aria-label="Hoje" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h2 className="font-bold">Hoje</h2>
                            {limit > 0 && (
                                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
                                    <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400" />
                                    {used >= limit ? "Meta de hoje concluída" : "Enviando agora"}
                                </span>
                            )}
                        </div>
                        {isLoading ? (
                            <div className="h-16 animate-pulse rounded-xl bg-overlay" />
                        ) : error ? (
                            <div role="alert" className="flex flex-col items-start gap-3 text-sm">
                                <p className="text-rose-300">Não foi possível carregar seus números de hoje.</p>
                                <button
                                    type="button"
                                    onClick={() => refetch()}
                                    className="h-11 rounded-xl border border-line-strong px-4 font-semibold hover:bg-sunken"
                                >
                                    Tentar de novo
                                </button>
                            </div>
                        ) : (
                            <div className="flex animate-fade-in flex-col gap-4">
                                <p className="text-[40px] font-extrabold leading-none">
                                    {used}{" "}
                                    <span className="text-xl font-semibold text-muted">
                                        {limit > 0 ? `de ${limit} candidaturas enviadas` : used === 1 ? "enviada hoje" : "enviadas hoje"}
                                    </span>
                                </p>
                                {limit > 0 && (
                                    <>
                                        <div role="img" aria-label={`${used} de ${limit} candidaturas enviadas hoje`} className="h-3 overflow-hidden rounded-full bg-overlay">
                                            <div className="h-full origin-left animate-grow-x rounded-full bg-accent transition-[width] duration-slow ease-motion" style={{ width: `${pct}%` }} />
                                        </div>
                                        <p className="text-sm text-muted">Para quando chegar a {limit}. Amanhã recomeça sozinha.</p>
                                    </>
                                )}
                            </div>
                        )}
                    </section>

                    <section aria-label="Últimas candidaturas" className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-6">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <h2 className="font-bold">Últimas candidaturas</h2>
                            <Link href="/relatorios" className="flex items-center gap-1 py-2 text-sm font-semibold text-accent-text">
                                Ver todas em Relatórios <ArrowRight size={16} aria-hidden />
                            </Link>
                        </div>
                        {metrics.history.length === 0 ? (
                            <p className="border-t border-line py-4 text-sm text-muted">
                                {isLoading ? "Carregando…" : "Ainda nenhuma. Assim que a campanha encontrar vagas, elas aparecem aqui."}
                            </p>
                        ) : (
                            <ul className="flex flex-col">
                                {metrics.history.slice(0, 5).map((a, i) => {
                                    const s = STATUS[a.status ?? "pending"];
                                    const row = (
                                        <>
                                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                                <span className="truncate text-[15px] font-semibold">{a.jobTitle ?? "Vaga"}</span>
                                                <span className="truncate text-[13px] text-muted">{detail(a)}</span>
                                            </div>
                                            <span className={`flex h-7 flex-none items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold ${s.className}`}>
                                                {s.icon}
                                                {s.label}
                                            </span>
                                        </>
                                    );
                                    return (
                                        <li key={a.id} style={{ "--i": i } as React.CSSProperties} className="animate-slide-up border-t border-line">
                                            {a.status === "needs_user" ? (
                                                <Link href={`/candidaturas/${a.id}/concluir`} className="flex items-center gap-4 py-3.5 hover:opacity-80">
                                                    {row}
                                                </Link>
                                            ) : (
                                                <div className="flex items-center gap-4 py-3.5">{row}</div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </div>

                <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
                    <section aria-label="Campanhas ativas" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                        <h2 className="font-bold">{active.length > 1 ? "Suas campanhas" : "Sua campanha"}</h2>
                        {active.map((c) => (
                            <div key={c.id} className="flex flex-col gap-3 border-t border-line pt-4 first-of-type:border-0 first-of-type:pt-0">
                                <div className="flex flex-col gap-1.5">
                                    <span className="font-semibold">{c.name}</span>
                                    <span className="flex items-center gap-1.5 text-[13px] text-muted">
                                        {c.platform === "ats" ? <Cloud size={16} aria-hidden /> : <BriefcaseBusiness size={16} aria-hidden />}
                                        {PLATFORM[c.platform as keyof typeof PLATFORM] ?? c.platform}
                                    </span>
                                    <span className="flex h-[26px] items-center gap-1.5 self-start rounded-full bg-emerald-500/15 px-2.5 text-[13px] font-semibold text-emerald-400">
                                        <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400" /> Ativa
                                    </span>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => c.id && pauseCampaign(c.id).then(() => refetch(), () => undefined)}
                                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong text-sm font-semibold hover:bg-sunken"
                                    >
                                        <Pause size={16} aria-hidden /> Pausar
                                    </button>
                                    <Link
                                        href={`/campanhas?campanha=${c.id}&modo=editar`}
                                        className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line-strong text-sm font-semibold hover:bg-sunken"
                                    >
                                        Editar
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </section>

                    <section aria-label="Totais" className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-6">
                        <h2 className="font-bold">Seus números</h2>
                        <dl className="flex flex-col gap-3">
                            {[
                                ["Candidaturas nos últimos 7 dias", week],
                                ["Enviadas desde o início", metrics.summary.applied],
                                ["Falharam (crédito devolvido)", metrics.summary.failed],
                                ["Créditos usados", metrics.creditsUsed],
                            ].map(([term, value]) => (
                                <div key={term} className="flex items-baseline justify-between gap-2">
                                    <dt className="text-sm text-muted">{term}</dt>
                                    <dd className="text-lg font-bold">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                </div>
            </div>
        </section>
    );
}
