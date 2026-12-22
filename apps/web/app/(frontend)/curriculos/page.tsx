"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Search, Sparkles } from "lucide-react";
import { SelectField } from "../../components/atoms/SelectField";
import { ConfirmDialog } from "../../components/molecules/ConfirmDialog";
import { ResumeCard } from "../../components/molecules/ResumeCard";
import { ResumeCardSkeleton } from "../../components/molecules/ResumeCardSkeleton";
import { useCampaigns } from "../../hooks/use-campaigns";
import { useResumes } from "../../hooks/use-resumes";
import type { Resume } from "../../types/resume";

export default function ResumesPage() {
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState<"newest" | "oldest" | "alpha">("newest");
    const [resumeToDelete, setResumeToDelete] = useState<Resume | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    // card que está saindo: fade-out antes de a exclusão tirá-lo da lista
    const [leavingId, setLeavingId] = useState<string | null>(null);
    const { resumes, isLoading, error, refetch, deleteResume } = useResumes();
    const { campaigns, refetch: refetchCampaigns } = useCampaigns();

    // usadas no aviso de exclusão: são as campanhas que o delete vai desativar
    const linkedCampaigns = resumeToDelete
        ? campaigns.filter((campaign) => campaign.resumeId === resumeToDelete.id)
        : [];

    const filteredResumes = [...resumes]
        .filter((resume) => {
            const query = search.toLowerCase().trim();
            return (
                resume.title.toLowerCase().includes(query) ||
                (resume.personalInfo?.jobTitle ?? "").toLowerCase().includes(query) ||
                (resume.personalInfo?.location ?? resume.personalInfo?.address ?? "").toLowerCase().includes(query)
            );
        })
        .sort((a, b) => {
            if (sort === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (sort === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            return a.title.localeCompare(b.title);
        });

    async function handleDeleteResume() {
        if (!resumeToDelete) return;

        // fecha o diálogo antes e só então o card sai: se a API falhar, o card volta sem pisca
        const { id } = resumeToDelete;
        setResumeToDelete(null);
        setIsDeleting(true);
        setLeavingId(id);

        try {
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((done) => setTimeout(done, 200));
            await deleteResume(id);
            // o delete desativa as campanhas vinculadas; sem isto a lista de campanhas
            // fica em cache mostrando "ativa" para uma campanha sem currículo
            await refetchCampaigns();
        } finally {
            setIsDeleting(false);
            setLeavingId(null);
        }
    }

    return (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-4 text-fg sm:gap-6">
            <div className="flex flex-col gap-4 border-b border-line pb-4 sm:pb-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        <Link href="/relatorios" className="transition-colors hover:text-slate-300">Relatórios</Link>
                        <span>/</span>
                        <span className="text-slate-300">Currículos</span>
                    </div>

                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-4xl">Meus currículos</h1>
                        <p className="mt-2 max-w-2xl text-sm text-slate-400 sm:text-base">
                            Consulte, organize e atualize os currículos que você usa nas campanhas de automação.
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <Link
                        href="/curriculos/analisar"
                        className="inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 sm:w-auto sm:px-5 text-sm font-semibold text-sky-300 transition hover:border-sky-400/40 hover:bg-sky-500/15"
                    >
                        <Sparkles size={17} />
                        Analisar com IA
                    </Link>
                    <Link
                        href="/curriculos/novo"
                        className="order-first inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 sm:order-none sm:w-auto text-sm font-semibold text-white shadow-[0_10px_30px_rgba(122,59,255,0.28)] transition hover:bg-accent-hover"
                    >
                        <Plus size={17} />
                        Novo currículo
                    </Link>
                </div>
            </div>

            <div className="sm:rounded-2xl sm:border sm:border-line sm:bg-surface sm:p-4">
                <div className="flex flex-col gap-3 lg:flex-row">
                    <label className="group flex h-12 flex-1 items-center gap-3 rounded-xl border border-line-strong bg-sunken px-4 transition-colors focus-within:border-accent/50">
                        <Search size={17} className="text-slate-500 transition-colors group-focus-within:text-slate-300" />
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Buscar currículos..."
                            className="h-full w-full bg-transparent text-sm text-fg outline-none placeholder:text-slate-500"
                        />
                    </label>

                    <div className="relative lg:w-64">
                        <SelectField
                            value={sort}
                            onChange={setSort}
                            options={[
                                { label: "Editado por último: mais recente", value: "newest" },
                                { label: "Editado por último: mais antigo", value: "oldest" },
                                { label: "Ordem alfabética", value: "alpha" },
                            ] as const}
                            clearable={false}
                        />
                    </div>
                </div>
            </div>

            {isLoading ? (
                <div className="grid gap-4 xl:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <ResumeCardSkeleton key={index} index={index} />
                    ))}
                </div>
            ) : error ? (
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-6 py-10 text-center">
                    <p className="text-lg font-semibold text-fg">Não foi possível carregar os currículos</p>
                    <p className="mt-2 text-sm text-slate-300">Verifique sua conexão e tente novamente.</p>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
                    >
                        Tentar novamente
                    </button>
                </div>
            ) : filteredResumes.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-2">
                    {filteredResumes.map((resume, index) => (
                        <ResumeCard key={resume.id} index={index} leaving={leavingId === resume.id} resume={resume} onDelete={setResumeToDelete} />
                    ))}
                </div>
            ) : resumes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
                    <p className="text-lg font-semibold text-fg">Nenhum currículo ainda.</p>
                    <p className="mt-2 text-sm text-slate-400">Crie seu primeiro currículo para começar!</p>
                </div>
            ) : (
                <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
                    <p className="text-lg font-semibold text-fg">Nenhum currículo encontrado</p>
                    <p className="mt-2 text-sm text-slate-400">
                        Tente outra busca ou crie um novo currículo para começar.
                    </p>
                </div>
            )}

            <div className="border-t border-line pt-5 text-sm text-slate-500">
                Exibindo {filteredResumes.length} de {resumes.length} currículos
            </div>

            <ConfirmDialog
                open={Boolean(resumeToDelete)}
                title="Excluir currículo"
                description={
                    linkedCampaigns.length ? (
                        <>
                            <p>
                                Este currículo está sendo usado por {linkedCampaigns.length} campanha(s), que serão
                                <strong className="text-slate-200"> desativadas</strong> ao excluí-lo:
                            </p>
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-300">
                                {linkedCampaigns.map((campaign) => (
                                    <li key={campaign.id}>{campaign.name}</li>
                                ))}
                            </ul>
                            <p className="mt-3">
                                Elas só poderão ser ativadas de novo depois que você{" "}
                                <Link href="/campanhas" className="text-sky-400 underline">
                                    editar cada campanha
                                </Link>{" "}
                                e selecionar outro currículo. Esta ação não pode ser desfeita.
                            </p>
                        </>
                    ) : (
                        "Tem certeza? Esta ação não pode ser desfeita."
                    )
                }
                confirmLabel="Excluir currículo"
                danger
                loading={isDeleting}
                onCancel={() => setResumeToDelete(null)}
                onConfirm={handleDeleteResume}
            />
        </section>
    );
}
