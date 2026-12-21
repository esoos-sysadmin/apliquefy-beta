"use client";

// Detalhes da campanha (canva "9 · Detalhes da campanha"): Visão geral (métricas só desta campanha)
// e Editar (nome, currículo, ritmo). A aba vem de ?aba=editar para o link poder ser compartilhado.

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BriefcaseBusiness, Cloud, FileText, Loader2, Pause, Pencil, Play, Search } from "lucide-react";
import { ConfirmDialog } from "../../../components/molecules/ConfirmDialog";
import { useCampaigns } from "../../../hooks/use-campaigns";
import { useApplicationMetrics } from "../../../hooks/use-application-metrics";
import { VisaoGeral } from "./visao-geral";
import { EditarCampanha } from "./editar";
import type { CampaignPlatform, CampaignStatus } from "../../../types/campaign";

const PLATFORM: Record<CampaignPlatform, { label: string; Icon: typeof Cloud }> = {
    ats: { label: "Sites de empresas · nuvem", Icon: Cloud },
    linkedin: { label: "LinkedIn · app no computador", Icon: BriefcaseBusiness },
    infojobs: { label: "InfoJobs · app no computador", Icon: Search },
};

const STATUS: Record<CampaignStatus, { label: string; className: string }> = {
    active: { label: "Ativa", className: "bg-emerald-500/15 text-emerald-400" },
    paused: { label: "Pausada", className: "bg-amber-500/15 text-amber-400" },
    inactive: { label: "Inativa", className: "bg-overlay text-muted" },
};

export default function CampaignDetailsPage() {
    return (
        <Suspense fallback={null}>
            <CampaignDetails />
        </Suspense>
    );
}

function CampaignDetails() {
    const { id } = useParams<{ id: string }>();
    const editing = useSearchParams().get("aba") === "editar";
    const { campaigns, isLoading, error, refetch, activateCampaign, pauseCampaign } = useCampaigns();
    const metrics = useApplicationMetrics(id, 1);
    const [toggling, setToggling] = useState(false);
    const router = useRouter();
    // Alterações não salvas na aba Editar: fechar/recarregar a aba do navegador e os links internos pedem confirmação.
    const [dirty, setDirty] = useState(false);
    const [leaveTo, setLeaveTo] = useState<string | null>(null);
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
    const guard = (href: string) => (event: React.MouseEvent) => {
        if (!dirty) return;
        event.preventDefault();
        setLeaveTo(href);
    };
    const campaign = campaigns.find((c) => c.id === id);

    if (!campaign) {
        return (
            <section className="mx-auto flex w-full max-w-4xl flex-col gap-4 text-fg">
                <BackLink />
                {isLoading ? (
                    <div className="h-40 animate-pulse rounded-2xl bg-sunken" />
                ) : (
                    <div role={error ? "alert" : undefined} className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
                        <p className="text-lg font-semibold">{error ? "Não foi possível carregar a campanha" : "Campanha não encontrada"}</p>
                        <p className="mt-2 text-sm text-muted">
                            {error ? "Verifique sua conexão e tente novamente." : "Ela pode ter sido excluída."}
                        </p>
                        {error && (
                            <button
                                type="button"
                                onClick={() => refetch()}
                                className="mt-5 h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hover"
                            >
                                Tentar de novo
                            </button>
                        )}
                    </div>
                )}
            </section>
        );
    }

    const status = STATUS[campaign.status];
    const { label: platformLabel, Icon: PlatformIcon } = PLATFORM[campaign.platform];
    const active = campaign.status === "active";
    // LinkedIn/InfoJobs ativam pelo app no computador (tem a sessão local); só a nuvem liga/desliga daqui.
    const canToggle = campaign.platform === "ats";

    async function toggle() {
        if (!campaign) return;
        setToggling(true);
        try {
            // o hook já mostra o erro em toast e revalida a lista
            await (active ? pauseCampaign(campaign.id) : activateCampaign(campaign.id));
            await metrics.refetch();
        } catch {
            // erro já mostrado pelo hook
        } finally {
            setToggling(false);
        }
    }

    return (
        <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 text-fg">
            <BackLink onClick={guard("/campanhas")} />

            <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="break-words text-2xl font-extrabold leading-tight sm:text-3xl">{campaign.name}</h1>
                        <span className={`flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${status.className}`}>
                            {active ? <Play size={12} strokeWidth={2.6} aria-hidden /> : <Pause size={12} strokeWidth={2.6} aria-hidden />}
                            {status.label}
                        </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[13px] text-muted">
                        <span className="flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1">
                            <PlatformIcon size={14} aria-hidden /> {platformLabel}
                        </span>
                        <span className="flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1">
                            <FileText size={14} aria-hidden /> {campaign.resume?.title ? `Currículo ${campaign.resume.title}` : "Sem currículo"}
                        </span>
                    </div>
                </div>

                <div className="flex w-full gap-2 sm:w-auto">
                    {canToggle && (
                        <button
                            type="button"
                            onClick={toggle}
                            disabled={toggling}
                            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line-strong px-5 text-sm font-semibold hover:bg-sunken disabled:opacity-60 sm:flex-none"
                        >
                            {toggling ? <Loader2 size={16} className="animate-spin" aria-hidden /> : active ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                            {active ? "Pausar" : "Ativar"}
                        </button>
                    )}
                    {!editing && (
                        <Link
                            href={`/campanhas/${campaign.id}?aba=editar`}
                            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line-strong px-5 text-sm font-semibold hover:bg-sunken sm:flex-none"
                        >
                            <Pencil size={16} aria-hidden /> Editar
                        </Link>
                    )}
                </div>
            </header>

            <nav aria-label="Seções da campanha" className="flex gap-2 border-b border-line">
                {[
                    { name: "Visão geral", href: `/campanhas/${campaign.id}`, current: !editing },
                    { name: "Editar", href: `/campanhas/${campaign.id}?aba=editar`, current: editing },
                ].map((tab) => (
                    <Link
                        key={tab.name}
                        href={tab.href}
                        replace
                        scroll={false}
                        onClick={tab.current ? undefined : guard(tab.href)}
                        aria-current={tab.current ? "page" : undefined}
                        className={`flex min-h-[44px] items-center border-b-2 px-4 text-sm font-semibold transition ${
                            tab.current ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
                        }`}
                    >
                        {tab.name}
                    </Link>
                ))}
            </nav>

            {editing ? (
                <EditarCampanha campaign={campaign} onDirtyChange={setDirty} />
            ) : (
                <VisaoGeral
                    campaign={campaign}
                    metrics={metrics.metrics}
                    isLoading={metrics.isLoading}
                    error={metrics.error}
                    onRetry={() => metrics.refetch()}
                    onToggle={canToggle ? toggle : undefined}
                    toggling={toggling}
                />
            )}

            <ConfirmDialog
                open={leaveTo !== null}
                title="Descartar alterações"
                description="Você mudou esta campanha e ainda não salvou. Se sair agora, as mudanças serão perdidas."
                confirmLabel="Descartar"
                cancelLabel="Continuar editando"
                danger
                onCancel={() => setLeaveTo(null)}
                onConfirm={() => {
                    const href = leaveTo;
                    setLeaveTo(null);
                    setDirty(false);
                    if (href) router.push(href);
                }}
            />
        </section>
    );
}

function BackLink({ onClick }: { onClick?: (event: React.MouseEvent) => void }) {
    return (
        <Link href="/campanhas" onClick={onClick} className="flex h-11 w-fit items-center gap-1.5 text-sm font-semibold text-accent-text">
            <ArrowLeft size={16} aria-hidden /> Minhas campanhas
        </Link>
    );
}
