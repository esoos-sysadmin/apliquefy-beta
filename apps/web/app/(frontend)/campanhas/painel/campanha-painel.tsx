"use client";

// Painel lateral de uma campanha (canva "9 · Detalhes da campanha"), aberto por cima de /campanhas.
// O estado fica na URL para deep link e Voltar: ?campanha=<id> (visão geral) e &modo=editar.

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BriefcaseBusiness, Cloud, FileText, Loader2, Pause, Pencil, Play, Search, X } from "lucide-react";
import { SidePanel } from "../../../components/organisms/SidePanel";
import { ConfirmDialog } from "../../../components/molecules/ConfirmDialog";
import { useCampaigns } from "../../../hooks/use-campaigns";
import { useApplicationMetrics } from "../../../hooks/use-application-metrics";
import { VisaoGeral } from "./visao-geral";
import { EditarCampanha } from "./editar";
import type { CampaignPlatform, CampaignStatus } from "../../../types/campaign";

const PLATFORM: Record<CampaignPlatform, { label: string; Icon: typeof Cloud }> = {
    ats: { label: "Sites de empresas", Icon: Cloud },
    linkedin: { label: "LinkedIn · app no computador", Icon: BriefcaseBusiness },
    infojobs: { label: "InfoJobs · app no computador", Icon: Search },
};

const STATUS: Record<CampaignStatus, { label: string; className: string }> = {
    active: { label: "Ativa", className: "bg-emerald-500/15 text-emerald-400" },
    paused: { label: "Pausada", className: "bg-amber-500/15 text-amber-400" },
    inactive: { label: "Inativa", className: "bg-overlay text-muted" },
};

const LIST = "/campanhas";

export function CampaignPanelHost() {
    const id = useSearchParams().get("campanha");
    // key: trocar de campanha zera o estado de edição
    return id ? <CampaignPanel key={id} id={id} /> : null;
}

function CampaignPanel({ id }: { id: string }) {
    const router = useRouter();
    const editing = useSearchParams().get("modo") === "editar";
    const { campaigns, isLoading, error, refetch, activateCampaign, pauseCampaign } = useCampaigns();
    const metrics = useApplicationMetrics(id, 1);
    const [toggling, setToggling] = useState(false);
    // alterações não salvas no modo Editar: fechar o painel e a aba do navegador pedem confirmação
    const [changes, setChanges] = useState(0);
    const [confirm, setConfirm] = useState(false);
    // saída animada: fechar = closing -> SidePanel termina a animação -> onClosed navega para a lista
    const [closing, setClosing] = useState(false);
    const campaign = campaigns.find((c) => c.id === id);

    useEffect(() => {
        if (!changes) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [changes]);

    const go = useCallback((href: string) => router.replace(href, { scroll: false }), [router]);
    const toView = () => go(`${LIST}?campanha=${id}`);
    const toList = () => go(LIST);
    // Editar é push: Voltar volta para a visão geral
    const toEdit = () => router.push(`${LIST}?campanha=${id}&modo=editar`, { scroll: false });
    const close = () => {
        if (closing) return;
        if (changes > 0) setConfirm(true);
        else setClosing(true);
    };

    const active = campaign?.status === "active";
    // sem candidaturas e pausada: Ativar e Editar já estão nos cartões do estado vazio (board da sheet vazia)
    const hideActions = !active && !metrics.isLoading && !metrics.error && metrics.metrics.summary.total === 0;
    // LinkedIn/InfoJobs ativam pelo app no computador (tem a sessão local); só a nuvem liga/desliga daqui
    const canToggle = campaign?.platform === "ats";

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

    const closeButton = (
        <button
            type="button"
            onClick={close}
            aria-label="Fechar painel"
            className="-mr-2 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
            <X size={20} aria-hidden />
        </button>
    );

    return (
        <>
            <SidePanel labelledBy="painel-titulo" onClose={close} closing={closing} onClosed={toList} fullOnMobile={editing}>
                {!campaign ? (
                    <>
                        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                            <h2 id="painel-titulo" className="text-lg font-bold">
                                Campanha
                            </h2>
                            {closeButton}
                        </header>
                        <div className="px-5 py-6">
                            {isLoading ? (
                                <div className="h-40 animate-pulse rounded-2xl bg-sunken" />
                            ) : (
                                <div role={error ? "alert" : undefined} className="rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
                                    <p className="text-lg font-semibold">{error ? "Não foi possível carregar a campanha" : "Campanha não encontrada"}</p>
                                    <p className="mt-2 text-sm text-muted">{error ? "Verifique sua conexão e tente novamente." : "Ela pode ter sido excluída."}</p>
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
                        </div>
                    </>
                ) : (
                    <>
                        <header className={`flex flex-none flex-col gap-3 border-b border-line px-5 ${editing ? "py-2 md:py-4" : "py-4"}`}>
                            <div className="flex items-center justify-between gap-3 md:items-start">
                                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                                    <h2 id="painel-titulo" className="break-words text-xl font-extrabold leading-tight">
                                        {editing ? "Editar campanha" : campaign.name}
                                    </h2>
                                    {editing ? (
                                        changes > 0 && (
                                            <span role="status" className="flex h-7 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent-text">
                                                <Pencil size={12} aria-hidden /> {changes} {changes === 1 ? "alteração" : "alterações"}
                                            </span>
                                        )
                                    ) : (
                                        <span className={`flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${STATUS[campaign.status].className}`}>
                                            {active ? <Play size={12} strokeWidth={2.6} aria-hidden /> : <Pause size={12} strokeWidth={2.6} aria-hidden />}
                                            {STATUS[campaign.status].label}
                                        </span>
                                    )}
                                </div>
                                {closeButton}
                            </div>
                            <div className={`flex-wrap gap-2 text-[13px] text-muted ${editing ? "hidden md:flex" : "flex"}`}>
                                <span className="flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1">
                                    {(() => {
                                        const { Icon, label } = PLATFORM[campaign.platform];
                                        return (
                                            <>
                                                <Icon size={14} aria-hidden /> {label}
                                            </>
                                        );
                                    })()}
                                </span>
                                <span className="flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1">
                                    <FileText size={14} aria-hidden /> {campaign.resume?.title ? `Currículo ${campaign.resume.title}` : "Sem currículo"}
                                </span>
                            </div>
                            {!editing && !hideActions && (
                                <div className="flex gap-2">
                                    {canToggle && (
                                        <button
                                            type="button"
                                            onClick={toggle}
                                            disabled={toggling}
                                            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line-strong px-5 text-sm font-semibold hover:bg-sunken disabled:opacity-60"
                                        >
                                            {toggling ? <Loader2 size={16} className="animate-spin" aria-hidden /> : active ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                                            {active ? "Pausar" : "Ativar"}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={toEdit}
                                        className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line-strong px-5 text-sm font-semibold hover:bg-sunken"
                                    >
                                        <Pencil size={16} aria-hidden /> Editar
                                    </button>
                                </div>
                            )}
                        </header>

                        {editing ? (
                            <EditarCampanha campaign={campaign} onChanges={setChanges} onDone={toView} onDeleted={toList} />
                        ) : (
                            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                                <VisaoGeral
                                    campaign={campaign}
                                    metrics={metrics.metrics}
                                    isLoading={metrics.isLoading}
                                    error={metrics.error}
                                    onRetry={() => metrics.refetch()}
                                    onToggle={canToggle ? toggle : undefined}
                                    onEdit={toEdit}
                                    toggling={toggling}
                                />
                            </div>
                        )}
                    </>
                )}
            </SidePanel>

            <ConfirmDialog
                open={confirm}
                title="Descartar alterações"
                description="Você mudou esta campanha e ainda não salvou. Se sair agora, as mudanças serão perdidas."
                confirmLabel="Descartar"
                cancelLabel="Continuar editando"
                danger
                onCancel={() => setConfirm(false)}
                onConfirm={() => {
                    setConfirm(false);
                    setClosing(true);
                }}
            />
        </>
    );
}
