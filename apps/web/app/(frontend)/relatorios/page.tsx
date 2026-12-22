"use client";

// Relatórios (canva "6 · uma pergunta por vez, detalhe só se tocar"): cada bloco responde
// uma pergunta; motivos, números extras e histórico completo só abrem sob demanda.

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Check, ChevronDown, ChevronRight, Clock, Cloud, ExternalLink, Minus, Briefcase, X } from "lucide-react";
import { SelectField } from "../../components/atoms/SelectField";
import { useCampaigns } from "../../hooks/use-campaigns";
import { useApplicationMetrics } from "../../hooks/use-application-metrics";
import { timeLeft } from "../../lib/countdown";
import type { ApplicationHistoryItem, ApplicationStatus } from "../../types/job";

type Filter = ApplicationStatus | "all";
type Period = 7 | 14;

const STATUS: Record<ApplicationStatus, { label: string; icon: React.ReactNode; className: string }> = {
    applied: { label: "Enviada", icon: <Check size={12} strokeWidth={2.6} aria-hidden />, className: "bg-emerald-500/15 text-emerald-400" },
    needs_user: { label: "Precisa de você", icon: <Clock size={12} aria-hidden />, className: "bg-orange-500/15 text-orange-400" },
    pending: { label: "Na fila", icon: <Clock size={12} aria-hidden />, className: "bg-sky-500/10 text-sky-300" },
    skipped: { label: "Ignorada", icon: <Minus size={12} strokeWidth={2.6} aria-hidden />, className: "bg-overlay text-muted" },
    failed: { label: "Falhou", icon: <X size={12} strokeWidth={2.6} aria-hidden />, className: "bg-rose-500/15 text-rose-400" },
};

const CHANNEL = {
    ats: { label: "Nuvem", icon: <Cloud size={12} aria-hidden /> },
    linkedin: { label: "LinkedIn", icon: <Briefcase size={12} aria-hidden /> },
    infojobs: { label: "InfoJobs", icon: <Briefcase size={12} aria-hidden /> },
} as const;

const card = "rounded-2xl border border-line bg-surface p-5 sm:p-6";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

// `FIT:` / `ELEGIBILIDADE:` etc. são marcadores que o engine grava para o backend agrupar em
// buckets. Servem ao gráfico, não ao leitor — na linha do histórico vai só o texto.
function formatReason(value: string | null) {
    if (!value?.trim()) return null;
    return value.replace(/^(FIT|ELEGIBILIDADE|PERGUNTA|BLOQUEIO|DESAFIO|HANDOFF|TENTATIVAS|AGENTE|FORMULÁRIO|ERRO):\s*/, "").trim() || null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
const initials = (name: string | null) =>
    (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
const dayNum = (iso: string) => iso.slice(8, 10);

function groupByDay(items: ApplicationHistoryItem[]) {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const groups: { key: string; label: string; items: ApplicationHistoryItem[] }[] = [];
    for (const item of items) {
        const iso = item.appliedAt ?? item.createdAt;
        const d = iso ? new Date(iso) : null;
        const key = d ? dayKey(d) : "sem-data";
        let group = groups.find((g) => g.key === key);
        if (!group) {
            const label = !d ? "Sem data" : key === dayKey(today) ? "Hoje" : key === dayKey(yesterday) ? "Ontem" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
            group = { key, label, items: [] };
            groups.push(group);
        }
        group.items.push(item);
    }
    return groups;
}

// Bloco que só abre se a pessoa tocar: botão real com aria-expanded.
function Disclosure({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="border-t border-line">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 py-3 text-left ${focus}`}
            >
                <span className="min-w-0">
                    <span className="block text-[15px] font-semibold">{title}</span>
                    {hint ? <span className="block text-[13px] text-muted">{hint}</span> : null}
                </span>
                <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted transition-transform duration-base ease-motion ${open ? "rotate-180" : ""}`} />
            </button>
            <div className="collapsible" data-open={open}>
                {/* sem padding no filho direto: ele precisa colapsar a 0 */}
                <div>
                    <div className="pb-4">{children}</div>
                </div>
            </div>
        </div>
    );
}

function Bars({ days, period }: { days: { date: string; count: number }[]; period: Period }) {
    const max = Math.max(1, ...days.map((d) => d.count));
    return (
        <div
            role="img"
            aria-label={`Vagas analisadas por dia nos últimos ${period} dias: ${days.map((d) => `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}: ${d.count}`).join(", ")}`}
            className={`flex h-44 items-end ${period === 7 ? "gap-2 sm:gap-4" : "gap-1 sm:gap-2"}`}
        >
            {days.map((d, i) => {
                const empty = d.count === 0;
                return (
                    <div key={d.date} style={{ "--i": Math.min(i, 14) } as React.CSSProperties} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                        <span className={`text-xs font-semibold ${empty ? "text-orange-400" : "text-fg"}`}>{d.count}</span>
                        {empty ? (
                            <div className="h-3 w-full rounded-md border border-dashed border-orange-400/70 bg-orange-500/10" />
                        ) : (
                            <div className="w-full origin-bottom animate-grow-y rounded-md bg-accent transition-[height] duration-slow ease-motion" style={{ height: `${Math.max(6, (d.count / max) * 100)}%` }} />
                        )}
                        <span className="text-[11px] capitalize text-muted sm:text-xs">{period === 7 ? weekday(d.date) : dayNum(d.date)}</span>
                    </div>
                );
            })}
        </div>
    );
}

function Row({ item, now }: { item: ApplicationHistoryItem; now: number }) {
    const status = STATUS[item.status ?? "pending"];
    const channel = item.platform ? CHANNEL[item.platform] : null;
    const reason = formatReason(item.reason);
    const extra =
        item.status === "needs_user" && item.needsUserUntil
            ? `Verificação pendente · faltam ${timeLeft(item.needsUserUntil, now)}`
            : item.status === "skipped"
              ? `Pulada${reason ? `: ${reason}` : ""} · sem crédito`
              : item.status === "failed"
                ? `${reason ?? "Não foi possível enviar"} · crédito devolvido`
                : reason;
    return (
        <li className="flex items-start gap-3 border-t border-line py-4 first:border-t-0">
            <div aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-sm font-bold text-accent-text">
                {initials(item.companyName)}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 break-words text-[15px] font-semibold">{item.jobTitle ?? "Vaga"}</span>
                    <span className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold ${status.className}`}>
                        {status.icon}
                        {status.label}
                    </span>
                </div>
                <span className="break-words text-[13px] text-muted">{[item.companyName, item.resumeTitle].filter(Boolean).join(" · ") || "—"}</span>
                {extra ? <span className="break-words text-[13px] text-muted">{extra}</span> : null}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {channel ? (
                        <span className="flex items-center gap-1">
                            {channel.icon}
                            {channel.label}
                        </span>
                    ) : null}
                    <span>{timeOf(item.appliedAt ?? item.createdAt)}</span>
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {item.status === "needs_user" ? (
                    <Link href={`/candidaturas/${item.id}/concluir`} className={`flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover ${focus}`}>
                        Resolver
                    </Link>
                ) : null}
                {item.jobUrl ? (
                    <a
                        href={item.jobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir a vaga ${item.jobTitle ?? ""}`.trim()}
                        className={`flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong text-muted hover:bg-sunken hover:text-fg ${focus}`}
                    >
                        <ExternalLink size={16} aria-hidden />
                    </a>
                ) : null}
            </div>
        </li>
    );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// useSearchParams exige Suspense no build do Next.
export default function ReportsPage() {
    return (
        <Suspense fallback={null}>
            <Reports />
        </Suspense>
    );
}

function Reports() {
    const { campaigns } = useCampaigns();
    // /relatorios?campanha=<id> abre já filtrado; id que não é UUID é ignorado (a API rejeitaria).
    const fromUrl = useSearchParams().get("campanha");
    const [campaignId, setCampaignId] = useState<string | "all">(() => (fromUrl && UUID.test(fromUrl) ? fromUrl : "all"));
    const [period, setPeriod] = useState<Period>(7);
    const [filter, setFilter] = useState<Filter>("all");
    const [page, setPage] = useState(1);
    const historyRef = useRef<HTMLElement>(null);

    // `overview` traz totais, gráfico e motivos (não dependem do filtro); `list` é o histórico filtrado.
    // Sem filtro e na página 1 as duas chaves são a mesma e o SWR faz uma só requisição.
    const overview = useApplicationMetrics(campaignId, 1);
    const list = useApplicationMetrics(campaignId, page, filter === "all" ? undefined : filter);
    const { summary, byResume, failureReasonsByStatus, creditsUsed, creditsRefunded, costPerApplication, dailyUsage, timeline } = overview.metrics;
    const pagination = list.pagination;
    const totalPages = pagination?.total_pages ?? 1;

    const days = timeline.slice(-period);
    const sum = (d: { count: number }[]) => d.reduce((n, x) => n + x.count, 0);
    const analyzed = sum(days);
    const previous = period === 7 && timeline.length >= 14 ? sum(timeline.slice(0, 7)) : null;
    const delta = previous === null ? null : analyzed - previous;
    const quietDays = (() => {
        let n = 0;
        for (let i = timeline.length - 1; i >= 0 && timeline[i]?.count === 0; i--) n++;
        return n;
    })();

    const notSent = summary.skipped + summary.failed;
    const inFlight = summary.pending + summary.needs_user;
    const waiting = useMemo(() => overview.metrics.history.filter((a) => a.status === "needs_user"), [overview.metrics.history]);
    // ponytail: "precisa de você" lido da 1ª página do histórico (mais recentes); o banner do layout cobre o resto.

    const [now, setNow] = useState(() => Date.now());
    const hasWaiting = waiting.length > 0 || list.metrics.history.some((a) => a.status === "needs_user");
    useEffect(() => {
        if (!hasWaiting) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [hasWaiting]);

    function showList(next: Filter) {
        setFilter(next);
        setPage(1);
        requestAnimationFrame(() => historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }

    const pct = (n: number) => (summary.total > 0 ? (n / summary.total) * 100 : 0);
    const attention = waiting.length > 0 || summary.needs_user > 0 || (quietDays >= 2 && dailyUsage.length > 0);
    const attentionCount = (summary.needs_user > 0 ? 1 : 0) + (quietDays >= 2 && dailyUsage.length > 0 ? 1 : 0);

    const chips: { value: Filter; label: string; count: number }[] = [
        { value: "all", label: "Todas", count: summary.total },
        { value: "needs_user", label: "Precisa de você", count: summary.needs_user },
        { value: "applied", label: "Enviadas", count: summary.applied },
        { value: "skipped", label: "Puladas", count: summary.skipped },
        { value: "failed", label: "Falharam", count: summary.failed },
    ];
    const groups = groupByDay(list.metrics.history);

    return (
        <section className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-6 pb-24 text-fg sm:pb-0">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[32px]">Relatórios</h1>
                    <p className="mt-1 text-[15px] text-muted">Como suas candidaturas estão indo.</p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <SelectField
                        value={campaignId}
                        onChange={(value) => {
                            setCampaignId(value);
                            setPage(1);
                        }}
                        options={[
                            { label: "Todas as campanhas", value: "all" },
                            ...campaigns.map((campaign) => ({ label: campaign.name, value: campaign.id })),
                        ]}
                        clearable={false}
                        className="sm:w-64"
                    />
                    <div role="group" aria-label="Período" className="grid grid-cols-2 gap-1 rounded-xl bg-overlay p-1">
                        {([7, 14] as const).map((p) => (
                            <button
                                key={p}
                                type="button"
                                aria-pressed={period === p}
                                onClick={() => setPeriod(p)}
                                className={`h-10 rounded-lg px-4 text-sm transition ${focus} ${
                                    period === p ? "bg-surface font-semibold text-fg shadow-sm" : "font-medium text-muted hover:text-fg"
                                }`}
                            >
                                {p} dias
                            </button>
                        ))}
                    </div>
                </div>
            </header>

            {overview.error ? (
                <div role="alert" className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-6 py-10 text-center">
                    <p className="text-lg font-semibold">Não foi possível carregar os relatórios</p>
                    <p className="mt-2 text-sm text-muted">Verifique sua conexão e tente novamente.</p>
                    <button
                        type="button"
                        onClick={() => overview.refetch()}
                        className={`mt-4 h-11 rounded-xl border border-line-strong px-4 text-sm font-semibold hover:bg-sunken ${focus}`}
                    >
                        Tentar de novo
                    </button>
                </div>
            ) : (
                <>
                    <section aria-label="Vagas analisadas por dia" className={`${card} flex flex-col gap-5`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h2 className="font-bold">Últimos {period} dias</h2>
                            {delta !== null && !overview.isLoading ? (
                                <span className="text-[13px] font-semibold text-muted">
                                    {delta === 0 ? "Igual aos 7 dias anteriores" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} que nos 7 dias anteriores`}
                                </span>
                            ) : null}
                        </div>
                        <p className="text-[40px] font-extrabold leading-none">
                            {overview.isLoading ? "—" : analyzed}{" "}
                            <span className="text-xl font-semibold text-muted">{analyzed === 1 ? "vaga analisada" : "vagas analisadas"}</span>
                        </p>
                        {overview.isLoading ? <div className="h-44 animate-pulse rounded-xl bg-overlay" /> : <Bars key={period} days={days} period={period} />}
                    </section>

                    {attention ? (
                        <section aria-label="Precisa de atenção" className={card}>
                            <div className="mb-2 flex items-center gap-2">
                                <h2 className="font-bold">Precisa de atenção</h2>
                                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-orange-500/15 px-2 text-xs font-bold text-orange-400">
                                    {attentionCount}
                                </span>
                            </div>
                            <ul className="flex flex-col">
                                {summary.needs_user > 0 ? (
                                    <li className="border-t border-line first:border-t-0">
                                        {waiting[0] ? (
                                            <Link href={`/candidaturas/${waiting[0].id}/concluir`} className={`flex min-h-14 items-center gap-3 py-3 hover:opacity-80 ${focus}`}>
                                                <AttentionBody
                                                    icon={<Clock size={20} aria-hidden />}
                                                    title={summary.needs_user === 1 ? "1 candidatura precisa de você" : `${summary.needs_user} candidaturas precisam de você`}
                                                    detail={`${waiting[0].jobTitle ?? "Vaga"}${waiting[0].needsUserUntil ? ` · resolva em ${timeLeft(waiting[0].needsUserUntil, now)}` : ""}`}
                                                />
                                            </Link>
                                        ) : (
                                            <button type="button" onClick={() => showList("needs_user")} className={`flex min-h-14 w-full items-center gap-3 py-3 text-left hover:opacity-80 ${focus}`}>
                                                <AttentionBody
                                                    icon={<Clock size={20} aria-hidden />}
                                                    title={summary.needs_user === 1 ? "1 candidatura precisa de você" : `${summary.needs_user} candidaturas precisam de você`}
                                                    detail="Ver quais são"
                                                />
                                            </button>
                                        )}
                                    </li>
                                ) : null}
                                {quietDays >= 2 && dailyUsage.length > 0 ? (
                                    <li className="flex min-h-14 items-center gap-3 border-t border-line py-3 first:border-t-0">
                                        <AttentionBody
                                            icon={<AlertTriangle size={20} aria-hidden />}
                                            title={`${quietDays} dias sem vagas analisadas`}
                                            detail="Se você usa o app do computador, confira se ele está aberto e com a sessão ativa."
                                        />
                                    </li>
                                ) : null}
                            </ul>
                        </section>
                    ) : null}

                    <section aria-label="O que aconteceu com as vagas" className={`${card} flex flex-col gap-4`}>
                        <div className="flex flex-col gap-1">
                            <h2 className="font-bold">O que aconteceu com as vagas</h2>
                            <p className="text-sm text-muted">
                                {summary.total > 0 ? `A gente encontrou ${plural(summary.total, "vaga", "vagas")} com os seus filtros.` : "Ainda não há vagas. Quando a campanha rodar, o resumo aparece aqui."}
                            </p>
                        </div>
                        {summary.total > 0 ? (
                            <>
                                <div
                                    role="img"
                                    aria-label={`Das ${summary.total} vagas: ${summary.applied} enviadas, ${summary.skipped} puladas, ${summary.failed} falharam${inFlight ? `, ${inFlight} em andamento` : ""}`}
                                    className="flex h-3 origin-left animate-grow-x overflow-hidden rounded-full bg-overlay"
                                >
                                    <div className="h-full bg-emerald-400 transition-[width] duration-slow ease-motion" style={{ width: `${pct(summary.applied)}%` }} />
                                    <div className="h-full bg-line-strong transition-[width] duration-slow ease-motion" style={{ width: `${pct(summary.skipped)}%` }} />
                                    <div className="h-full bg-rose-400 transition-[width] duration-slow ease-motion" style={{ width: `${pct(summary.failed)}%` }} />
                                </div>
                                <ul className="flex flex-col">
                                    <PipelineRow
                                        dot="bg-emerald-400"
                                        title="Enviadas"
                                        detail={costPerApplication > 0 ? `Usaram ${costPerApplication.toLocaleString("pt-BR")} ${costPerApplication === 1 ? "crédito" : "créditos"} cada` : "Candidaturas concluídas"}
                                        count={summary.applied}
                                        onClick={() => showList("applied")}
                                    />
                                    <PipelineRow
                                        dot="bg-line-strong"
                                        title="Puladas pelos seus filtros"
                                        detail="Não gastaram crédito"
                                        count={summary.skipped}
                                        onClick={() => showList("skipped")}
                                    />
                                    <PipelineRow
                                        dot="bg-rose-400"
                                        title="Falharam"
                                        detail="O crédito voltou na hora"
                                        count={summary.failed}
                                        onClick={() => showList("failed")}
                                    />
                                    {inFlight > 0 ? (
                                        <PipelineRow
                                            dot="bg-sky-300"
                                            title="Em andamento"
                                            detail="Na fila ou esperando você"
                                            count={inFlight}
                                            onClick={() => showList(summary.needs_user > 0 ? "needs_user" : "pending")}
                                        />
                                    ) : null}
                                </ul>
                            </>
                        ) : null}

                        {notSent > 0 ? (
                            <div className="-mb-2">
                                {summary.skipped > 0 ? (
                                    <Disclosure title="Por que foram puladas" hint={`${plural(summary.skipped, "vaga", "vagas")} · nenhum crédito gasto`}>
                                        <ReasonList reasons={failureReasonsByStatus.skipped} total={summary.skipped} />
                                    </Disclosure>
                                ) : null}
                                {summary.failed > 0 ? (
                                    <Disclosure title="Por que falharam" hint={`${plural(summary.failed, "vaga", "vagas")} · o crédito voltou na hora`}>
                                        <ReasonList reasons={failureReasonsByStatus.failed} total={summary.failed} />
                                        <p className="mt-4 text-[13px] text-muted">Falhas no site da empresa não dependem de você.</p>
                                    </Disclosure>
                                ) : null}
                            </div>
                        ) : null}
                    </section>

                    <section ref={historyRef} aria-label="Últimas candidaturas" className={`${card} scroll-mt-4`}>
                        <div className="mb-4 flex flex-col gap-1">
                            <h2 className="font-bold">Últimas candidaturas</h2>
                            <p className="text-sm text-muted">Cada vaga que a campanha analisou e o que aconteceu com ela.</p>
                        </div>
                        <div role="group" aria-label="Filtrar por situação" className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-2">
                            {chips.map((c) => (
                                <button
                                    key={c.value}
                                    type="button"
                                    aria-pressed={filter === c.value}
                                    onClick={() => {
                                        setFilter(c.value);
                                        setPage(1);
                                    }}
                                    className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-base ease-motion ${focus} ${
                                        filter === c.value ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong text-muted hover:bg-sunken hover:text-fg"
                                    }`}
                                >
                                    {c.label}
                                    <span className="text-xs font-bold opacity-80">{c.count}</span>
                                </button>
                            ))}
                        </div>

                        {list.error ? (
                            <p role="alert" className="py-8 text-center text-sm text-rose-300">Não foi possível carregar as candidaturas.</p>
                        ) : list.isLoading ? (
                            <p className="py-8 text-center text-sm text-muted">Carregando…</p>
                        ) : groups.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted">Nenhuma candidatura encontrada.</p>
                        ) : (
                            <div key={`${filter}-${page}`} className="animate-fade-in">
                            {groups.map((g) => (
                                <div key={g.key}>
                                    <h3 className="mt-4 flex items-baseline gap-2 text-sm font-bold">
                                        {g.label}
                                        <span className="font-normal text-muted">{plural(g.items.length, "candidatura", "candidaturas")}</span>
                                    </h3>
                                    <ul className="mt-1">
                                        {g.items.map((item) => (
                                            <Row key={item.id} item={item} now={now} />
                                        ))}
                                    </ul>
                                </div>
                            ))}
                            </div>
                        )}

                        {totalPages > 1 ? (
                            <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
                                <span className="text-center sm:text-left">Página {pagination?.page ?? page} de {totalPages}</span>
                                <div className="grid grid-cols-2 gap-2 sm:flex">
                                    <button
                                        type="button"
                                        onClick={() => setPage((c) => Math.max(1, c - 1))}
                                        disabled={page <= 1}
                                        className={`h-11 rounded-xl border border-line-strong px-4 font-semibold text-fg hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-40 ${focus}`}
                                    >
                                        Anterior
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPage((c) => Math.min(totalPages, c + 1))}
                                        disabled={page >= totalPages}
                                        className={`h-11 rounded-xl border border-line-strong px-4 font-semibold text-fg hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-40 ${focus}`}
                                    >
                                        Próxima
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </section>

                    <section aria-label="Mais números" className={`${card} !py-2`}>
                        <Disclosure title="Créditos" hint="Quanto foi gasto e devolvido">
                            <dl className="grid grid-cols-2 gap-4 text-sm">
                                <Stat label="Gastos" value={creditsUsed} />
                                <Stat label="Devolvidos por falha" value={creditsRefunded} />
                                {costPerApplication > 0 ? <Stat label="Custo médio por envio" value={costPerApplication.toLocaleString("pt-BR")} /> : null}
                            </dl>
                        </Disclosure>
                        <Disclosure title="Limite diário de hoje" hint="Uso das campanhas ativas">
                            {dailyUsage.length === 0 ? (
                                <p className="text-sm text-muted">Nenhuma campanha ativa no escopo.</p>
                            ) : (
                                <ul className="flex flex-col gap-4">
                                    {dailyUsage.map((c) => {
                                        const p = c.limit > 0 ? Math.min(100, Math.round((c.used / c.limit) * 100)) : 0;
                                        return (
                                            <li key={c.campaignId}>
                                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                                    <span className="min-w-0 truncate">{c.campaignName}</span>
                                                    <span className="shrink-0 text-muted">{c.used}/{c.limit || "∞"}</span>
                                                </div>
                                                <div
                                                    role="img"
                                                    aria-label={`${c.used} de ${c.limit || "sem limite"} hoje`}
                                                    className="mt-1.5 h-2 overflow-hidden rounded-full bg-overlay"
                                                >
                                                    <div className={`h-full rounded-full transition-[width,background-color] duration-slow ease-motion ${p >= 100 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${p}%` }} />
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Disclosure>
                        <Disclosure title="Desempenho por currículo" hint="Candidaturas enviadas com cada currículo">
                            {byResume.length === 0 ? (
                                <p className="text-sm text-muted">Nenhuma candidatura registrada ainda.</p>
                            ) : (
                                <ul className="flex flex-col gap-2">
                                    {byResume.map((row) => (
                                        <li key={row.resumeId || row.resumeTitle} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-sunken px-4 py-3 text-sm">
                                            <span className="min-w-0 break-words font-medium">{row.resumeTitle}</span>
                                            <span className="shrink-0 text-muted">
                                                <span className="font-semibold text-emerald-400">{row.applied}</span> enviadas · {row.total} no total
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Disclosure>
                    </section>
                </>
            )}
        </section>
    );
}

function AttentionBody({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
    return (
        <>
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                {icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold">{title}</span>
                <span className="break-words text-[13px] text-muted">{detail}</span>
            </span>
        </>
    );
}

function PipelineRow({ dot, title, detail, count, onClick }: { dot: string; title: string; detail: string; count: number; onClick: () => void }) {
    return (
        <li className="border-t border-line first:border-t-0">
            <button
                type="button"
                onClick={onClick}
                aria-label={`${title}: ${count}. Ver as vagas`}
                className={`flex min-h-14 w-full items-center gap-3 py-3 text-left hover:opacity-80 ${focus}`}
            >
                <span aria-hidden className={`h-3 w-3 shrink-0 rounded-full ${dot}`} />
                <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{title}</span>
                    <span className="text-[13px] text-muted">{detail}</span>
                </span>
                <span className="text-xl font-extrabold">{count}</span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
            </button>
        </li>
    );
}

function Stat({ label, value }: { label: string; value: number | string }) {
    return (
        <div>
            <dt className="text-[13px] text-muted">{label}</dt>
            <dd className="mt-0.5 text-2xl font-extrabold">{value}</dd>
        </div>
    );
}

function ReasonList({ reasons, total }: { reasons: { reason: string; count: number }[]; total: number }) {
    if (reasons.length === 0) return <p className="text-sm text-muted">Nenhum motivo registrado.</p>;
    return (
        <ul className="flex flex-col gap-4">
            {reasons.map((r) => (
                <li key={r.reason} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words text-[15px] font-medium">{r.reason}</span>
                        <span className="shrink-0 text-[13px] text-muted">
                            {plural(r.count, "vaga", "vagas")} · {Math.round((r.count / total) * 100)}%
                        </span>
                    </div>
                    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-overlay">
                        <div className="h-full rounded-full bg-accent transition-[width] duration-slow ease-motion" style={{ width: `${Math.min(100, (r.count / total) * 100)}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}
