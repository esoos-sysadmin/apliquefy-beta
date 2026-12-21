"use client";

// Aba "Visão geral": só o que o backend já calcula por campanha (GET /job-applications?campaign_id=).

import Link from "next/link";
import { ArrowRight, Check, Clock, CreditCard, Loader2, Minus, Play, SearchX, X } from "lucide-react";
import { useCredits } from "../../../hooks/use-credits";
import { atsSeniorityOptions, atsWorkModelOptions } from "../../../lib/constants/campaign-options";
import { getCampaignLocation } from "../../../lib/helpers/campaign";
import type { Campaign } from "../../../types/campaign";
import type { ApplicationMetrics, ApplicationStatus } from "../../../types/job";

// ponytail: mesmo mapa de inicio/hoje.tsx; extrair para um módulo comum se uma terceira tela precisar.
const STATUS: Record<ApplicationStatus, { label: string; icon: React.ReactNode; className: string }> = {
    applied: { label: "Enviada", icon: <Check size={14} strokeWidth={2.6} />, className: "bg-emerald-500/15 text-emerald-400" },
    needs_user: { label: "Precisa de você", icon: <Clock size={14} />, className: "bg-orange-500/15 text-orange-400" },
    pending: { label: "Na fila", icon: <Clock size={14} />, className: "bg-sky-500/10 text-sky-300" },
    skipped: { label: "Ignorada", icon: <Minus size={14} />, className: "bg-overlay text-muted" },
    failed: { label: "Falhou", icon: <X size={14} />, className: "bg-rose-500/15 text-rose-400" },
};

const WHERE = { ats: "sites de empresas", linkedin: "o LinkedIn", infojobs: "o InfoJobs" };

const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

// Hoje → só a hora; antes → dia/mês.
function when(iso: string | null) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toDateString() === new Date().toDateString() ? time.format(d) : dayMonth.format(d);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function VisaoGeral({
    campaign,
    metrics,
    isLoading,
    error,
    onRetry,
    onToggle,
    toggling,
}: {
    campaign: Campaign;
    metrics: ApplicationMetrics;
    isLoading: boolean;
    error: unknown;
    onRetry: () => void;
    onToggle?: () => void;
    toggling: boolean;
}) {
    const { balance } = useCredits();
    const { summary } = metrics;
    const active = campaign.status === "active";
    // dailyUsage só traz campanhas ativas
    const today = metrics.dailyUsage.find((d) => d.campaignId === campaign.id);
    const pct = today?.limit ? Math.min(100, Math.round((today.used / today.limit) * 100)) : 0;
    const empty = summary.total === 0;

    return (
        <div className="flex flex-wrap items-start gap-6">
            <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-6">
                {isLoading ? (
                    <div className="h-48 animate-pulse rounded-2xl bg-sunken" />
                ) : error ? (
                    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-6 text-sm">
                        <p className="text-rose-300">Não foi possível carregar as métricas desta campanha.</p>
                        <button type="button" onClick={onRetry} className="h-11 rounded-xl border border-line-strong px-4 font-semibold hover:bg-sunken">
                            Tentar de novo
                        </button>
                    </div>
                ) : empty ? (
                    <section aria-label="Sem candidaturas" className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                            <SearchX size={26} aria-hidden />
                        </span>
                        <h2 className="text-lg font-bold">Ainda sem candidaturas</h2>
                        <p className="max-w-md text-sm text-muted">
                            {campaign.platform !== "ats"
                                ? "Esta campanha roda no app do computador. Abra o app e ative por lá."
                                : active
                                  ? "Ela já está procurando vagas. As candidaturas aparecem aqui assim que houver."
                                  : "Esta campanha não está ativa. Ative e ela começa a procurar vagas na hora."}
                        </p>
                        {onToggle && !active && (
                            <button
                                type="button"
                                onClick={onToggle}
                                disabled={toggling}
                                className="mt-2 flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
                            >
                                {toggling ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Play size={16} aria-hidden />}
                                Ativar campanha
                            </button>
                        )}
                        {campaign.platform !== "ats" && (
                            <Link href="/desktop" className="mt-1 text-sm font-semibold text-accent-text underline">
                                Baixar o app desktop
                            </Link>
                        )}
                    </section>
                ) : (
                    <>
                        {today && (
                            <section aria-label="Hoje" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <h2 className="font-bold">Hoje</h2>
                                    {today.limit > 0 && (
                                        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
                                            <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400" />
                                            {today.used >= today.limit ? "Meta de hoje concluída" : "Enviando agora"}
                                        </span>
                                    )}
                                </div>
                                <p className="text-[40px] font-extrabold leading-none">
                                    {today.used}{" "}
                                    <span className="text-xl font-semibold text-muted">
                                        {today.limit > 0 ? `de ${today.limit} candidaturas` : today.used === 1 ? "enviada hoje" : "enviadas hoje"}
                                    </span>
                                </p>
                                {today.limit > 0 && (
                                    <div
                                        role="img"
                                        aria-label={`${today.used} de ${today.limit} candidaturas enviadas hoje`}
                                        className="h-3 overflow-hidden rounded-full bg-overlay"
                                    >
                                        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
                                    </div>
                                )}
                            </section>
                        )}

                        <section aria-label="Desde o início" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h2 className="font-bold">Desde o início · {dayMonth.format(new Date(campaign.createdAt))}</h2>
                                <span className="text-sm text-muted">{plural(summary.total, "vaga encontrada", "vagas encontradas")}</span>
                            </div>
                            <dl className="grid gap-3 sm:grid-cols-3">
                                {[
                                    { dot: "bg-emerald-400", term: "Enviadas", value: summary.applied, note: metrics.costPerApplication > 0 ? `${plural(metrics.costPerApplication, "crédito", "créditos")} cada` : "" },
                                    { dot: "bg-slate-400", term: "Puladas", value: summary.skipped, note: "sem crédito" },
                                    { dot: "bg-rose-400", term: "Falharam", value: summary.failed, note: "crédito voltou" },
                                ].map((s) => (
                                    <div key={s.term} className="flex flex-col gap-1 rounded-xl bg-sunken p-4">
                                        <dt className="flex items-center gap-2 text-sm text-muted">
                                            <span aria-hidden className={`h-2 w-2 rounded-full ${s.dot}`} />
                                            {s.term}
                                        </dt>
                                        <dd className="text-3xl font-extrabold leading-tight">{s.value}</dd>
                                        {s.note && <dd className="text-xs text-muted">{s.note}</dd>}
                                    </div>
                                ))}
                            </dl>
                            {summary.pending + summary.needs_user > 0 && (
                                <p className="text-sm text-muted">
                                    {plural(summary.pending + summary.needs_user, "vaga ainda na fila ou esperando você", "vagas ainda na fila ou esperando você")}.
                                </p>
                            )}
                            {metrics.failureReasons.length > 0 && (
                                <details className="group rounded-xl border border-line">
                                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-accent-text">
                                        Por que algumas não foram enviadas
                                        <ArrowRight size={16} aria-hidden className="transition group-open:rotate-90" />
                                    </summary>
                                    <ul className="flex flex-col border-t border-line px-4 py-2">
                                        {metrics.failureReasons.map((r) => (
                                            <li key={r.reason} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                                                <span>{r.reason}</span>
                                                <span className="font-semibold">{r.count}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                            )}
                        </section>

                        <section aria-label="Últimas candidaturas" className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-6">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <h2 className="font-bold">Últimas candidaturas</h2>
                                <Link href={`/relatorios?campanha=${campaign.id}`} className="flex items-center gap-1 py-2 text-sm font-semibold text-accent-text">
                                    Ver todas <ArrowRight size={16} aria-hidden />
                                </Link>
                            </div>
                            <ul className="flex flex-col">
                                {metrics.history.slice(0, 5).map((a) => {
                                    const s = STATUS[a.status ?? "pending"];
                                    const row = (
                                        <>
                                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                                <span className="truncate text-[15px] font-semibold">{a.jobTitle ?? "Vaga"}</span>
                                                <span className="truncate text-[13px] text-muted">
                                                    {[a.companyName ?? "Empresa", when(a.appliedAt ?? a.createdAt)].filter(Boolean).join(" · ")}
                                                </span>
                                            </div>
                                            <span className={`flex h-7 flex-none items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold ${s.className}`}>
                                                {s.icon}
                                                {s.label}
                                            </span>
                                        </>
                                    );
                                    return (
                                        <li key={a.id} className="border-t border-line">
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
                        </section>

                        <p className="flex items-center gap-2 text-sm text-muted">
                            <CreditCard size={16} aria-hidden />
                            {plural(metrics.creditsUsed, "crédito usado", "créditos usados")} · {metrics.creditsRefunded} devolvido{metrics.creditsRefunded === 1 ? "" : "s"}
                        </p>
                    </>
                )}
            </div>

            <aside aria-label="O que ela faz" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-2xl border border-line bg-surface p-6">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="font-bold">O que ela vai fazer</h2>
                    <Link href={`/campanhas/${campaign.id}?aba=editar`} className="flex h-11 items-center text-sm font-semibold text-accent-text">
                        Editar
                    </Link>
                </div>
                <Plan campaign={campaign} credits={balance?.balance} />
            </aside>
        </div>
    );
}

function Plan({ campaign, credits }: { campaign: Campaign; credits?: number }) {
    const raw = campaign[`${campaign.platform}Config` as "atsConfig" | "linkedinConfig" | "infojobsConfig"]?.searchTerms;
    const terms = (raw ?? "").split(",").map((t) => t.trim()).filter(Boolean);
    const ats = campaign.atsConfig;
    const filters =
        campaign.platform === "ats"
            ? [
                  ats?.workModels?.length ? atsWorkModelOptions.filter((o) => ats.workModels?.includes(o.value)).map((o) => o.label).join(" ou ") : "",
                  ats?.seniorities?.length ? atsSeniorityOptions.filter((o) => ats.seniorities?.includes(o.value)).map((o) => o.label).join(" ou ") : "",
                  ats?.locationTerm?.trim() || "qualquer local",
              ]
            : [getCampaignLocation(campaign)];
    const limit = campaign.dailyLimit ?? 0;

    const lines = [
        terms.length ? `Procura ${terms.map((t) => `“${t}”`).join(", ")} em ${WHERE[campaign.platform]}` : `Procura vagas em ${WHERE[campaign.platform]}`,
        filters.filter(Boolean).join(" · "),
        limit > 0 ? `Até ${limit} candidaturas por dia` : "Sem limite diário",
        credits != null && limit > 0
            ? credits >= limit
                ? `Com seus ${credits} créditos, dá para uns ${Math.floor(credits / limit)} dias`
                : `Seus ${credits} créditos não cobrem um dia nesse ritmo`
            : "",
    ].filter(Boolean);

    return (
        <ul className="flex flex-col gap-3 text-sm">
            {lines.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                    <Check size={16} className="mt-0.5 shrink-0 text-accent-text" aria-hidden />
                    <span>{line}</span>
                </li>
            ))}
        </ul>
    );
}
