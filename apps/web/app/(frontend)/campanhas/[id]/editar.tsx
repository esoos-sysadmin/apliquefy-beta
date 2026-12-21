"use client";

// Aba "Editar". Canal e plataforma são fixos. Nome, currículo, ritmo e (nuvem) as vagas e a nota
// mínima vão no PATCH /campaigns/[id]; filtros de LinkedIn/InfoJobs continuam só leitura.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { mutate as revalidate } from "swr";
import { Check, Info, Lock, Pencil, Trash2 } from "lucide-react";
import { SelectField } from "../../../components/atoms/SelectField";
import { ConfirmDialog } from "../../../components/molecules/ConfirmDialog";
import { FormErrorBanner } from "../../../components/molecules/FormErrorBanner";
import { FitScoreCard } from "../../../components/molecules/FitScoreCard";
import { AtsParametersForm, type AtsFormValues } from "../../../components/organisms/AtsParametersForm";
import { useCampaigns } from "../../../hooks/use-campaigns";
import { useCredits } from "../../../hooks/use-credits";
import { useResumes } from "../../../hooks/use-resumes";
import { ApiError } from "../../../lib/api-client";
import { atsConfigPayload, atsConfigToValues, searchErrors } from "../../../lib/ats-config";
import { flattenZodErrorTree, type FieldError } from "../../../lib/format-field-errors";
import { getCampaignParams } from "../../../lib/helpers/campaign-params";
import type { Campaign } from "../../../types/campaign";

const PACES = [10, 30, 50];
const WHERE = { ats: "Sites de empresas (nuvem)", linkedin: "LinkedIn (app no computador)", infojobs: "InfoJobs (app no computador)" };

const inputClass =
    "h-12 w-full rounded-xl border border-line-strong bg-sunken px-4 text-sm text-fg outline-none transition placeholder:text-slate-500 focus:border-accent";

export function EditarCampanha({ campaign, onDirtyChange }: { campaign: Campaign; onDirtyChange: (dirty: boolean) => void }) {
    const router = useRouter();
    const { resumes } = useResumes();
    const { balance } = useCredits();
    const { updateCampaign, deleteCampaign } = useCampaigns();
    const [name, setName] = useState(campaign.name);
    // "" = campanha órfã (currículo excluído): o select abre vazio
    const [resumeId, setResumeId] = useState(campaign.resumeId ?? "");
    const [dailyLimit, setDailyLimit] = useState(campaign.dailyLimit ?? 50);
    const [customPace, setCustomPace] = useState(() => !PACES.includes(campaign.dailyLimit ?? 50));
    const isAts = campaign.platform === "ats";
    const [atsValues, setAtsValues] = useState<AtsFormValues>(() => atsConfigToValues(campaign.atsConfig));
    const [errors, setErrors] = useState<FieldError[]>([]);
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [confirmDiscard, setConfirmDiscard] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const atsPayload = isAts ? atsConfigPayload(atsValues) : undefined;
    const savedAts = atsConfigPayload(atsConfigToValues(campaign.atsConfig));
    // "Que vagas" e a nota mínima contam como alterações separadas
    const withoutFit = (p: typeof savedAts) => JSON.stringify({ ...p, fitMinScore: 0 });
    const vagasChanged = atsPayload !== undefined && withoutFit(atsPayload) !== withoutFit(savedAts);
    const fitChanged = atsPayload !== undefined && atsPayload.fitMinScore !== savedAts.fitMinScore;
    const atsChanged = vagasChanged || fitChanged;
    const changes = [name !== campaign.name, resumeId !== (campaign.resumeId ?? ""), dailyLimit !== (campaign.dailyLimit ?? 50), vagasChanged, fitChanged].filter(Boolean).length;

    // avisa a página para proteger as outras saídas (abas, link de volta, fechar a aba do navegador)
    useEffect(() => {
        onDirtyChange(changes > 0);
        return () => onDirtyChange(false);
    }, [changes, onDirtyChange]);
    const params = getCampaignParams(campaign);
    const credits = balance?.balance;
    const overview = `/campanhas/${campaign.id}`;

    async function save() {
        // sem alterações: nada a enviar (o botão fica ativo para o 1º clique valer mesmo com texto
        // pendente no campo de cargos: o blur o confirma antes e `changes` já vem atualizado)
        if (changes === 0) return router.replace(overview);
        // mesmas regras do updateCampaignSchema, para não estourar 400 à toa
        const found: FieldError[] = [];
        if (name.trim().length < 3) found.push({ path: "name", label: "Nome da campanha", message: "Use ao menos 3 caracteres" });
        if (!(dailyLimit >= 1 && dailyLimit <= 200)) found.push({ path: "dailyLimit", label: "Candidaturas por dia", message: "Informe um número de 1 a 200" });
        if (isAts) found.push(...searchErrors(atsValues.searchTerms, atsValues.location, { excludeTerms: atsValues.excludeTerms }));
        setErrors(found);
        if (found.length) return;

        setSaving(true);
        try {
            await updateCampaign(campaign.id, {
                name: name.trim(),
                // vazio não sobrescreve o currículo
                resumeId: resumeId || undefined,
                dailyLimit,
                // só a config que mudou; o PATCH troca a config inteira
                ...(atsChanged && { atsConfig: atsPayload }),
            });
            // o card "Hoje" e os totais usam o limite da campanha: refaz as métricas (desta e da lista geral)
            await revalidate((key) => Array.isArray(key) && key[0] === "application-metrics");
            router.push(overview);
        } catch (error) {
            if (error instanceof ApiError && error.status === 400 && error.details) setErrors(flattenZodErrorTree(error.details));
        } finally {
            setSaving(false);
        }
    }

    async function remove() {
        setDeleting(true);
        try {
            await deleteCampaign(campaign.id);
            router.push("/campanhas");
        } catch {
            setDeleting(false);
            setConfirmDelete(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
                <div role="note" className="flex min-w-0 flex-1 items-start gap-2.5 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
                    <Info size={18} className="mt-0.5 shrink-0 text-accent-text" aria-hidden />
                    Mudanças valem para as próximas vagas. O que já foi enviado não muda.
                </div>
                {changes > 0 && (
                    <span className="flex h-8 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent-text" role="status">
                        <Pencil size={12} aria-hidden /> {changes} {changes === 1 ? "alteração" : "alterações"}
                    </span>
                )}
            </div>

            <FormErrorBanner errors={errors} />

            <section aria-label="Onde procurar" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted">Onde procurar</span>
                        <span className="font-semibold">{WHERE[campaign.platform]}</span>
                    </div>
                    <Lock size={18} className="text-muted" role="img" aria-label="Não editável" />
                </div>
                <p className="text-sm text-muted">
                    Para procurar em outro lugar,{" "}
                    <Link href="/campanhas/nova" className="font-semibold text-accent-text underline">
                        crie uma campanha nova
                    </Link>
                    .
                </p>
            </section>

            <section aria-labelledby="ed-nome" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
                <h2 id="ed-nome" className="font-bold">
                    Nome e currículo
                </h2>
                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Nome da campanha</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                </label>
                <div className="flex flex-col gap-1.5">
                    <span id="ed-curriculo" className="text-sm font-semibold">
                        Currículo
                    </span>
                    <SelectField
                        value={resumeId}
                        onChange={setResumeId}
                        options={resumes.map((r) => ({ label: r.title, value: r.id }))}
                        placeholder="Selecione um currículo"
                        clearable={false}
                        labelledBy="ed-curriculo"
                    />
                </div>
            </section>

            <section aria-labelledby="ed-ritmo" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
                <h2 id="ed-ritmo" className="font-bold">
                    Candidaturas por dia
                </h2>
                <div className="flex flex-wrap gap-2">
                    {PACES.map((p) => {
                        const on = !customPace && dailyLimit === p;
                        return (
                            <button
                                key={p}
                                type="button"
                                aria-pressed={on}
                                onClick={() => {
                                    setCustomPace(false);
                                    setDailyLimit(p);
                                }}
                                className={`flex h-11 min-w-[72px] items-center justify-center gap-1.5 rounded-full border px-5 text-sm font-semibold transition ${
                                    on ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong text-muted hover:border-accent"
                                }`}
                            >
                                {on && <Check size={16} strokeWidth={2.6} aria-hidden />}
                                {p}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        aria-pressed={customPace}
                        onClick={() => setCustomPace(true)}
                        className={`flex h-11 items-center justify-center gap-1.5 rounded-full border px-5 text-sm font-semibold transition ${
                            customPace ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong text-muted hover:border-accent"
                        }`}
                    >
                        {customPace && <Check size={16} strokeWidth={2.6} aria-hidden />}
                        Outro
                    </button>
                </div>
                {customPace && (
                    <label className="flex items-center gap-3 text-sm font-semibold">
                        Outro número
                        <input
                            autoFocus
                            value={dailyLimit || ""}
                            onChange={(e) => setDailyLimit(Math.min(200, Number(e.target.value.replace(/\D/g, "").slice(0, 3))))}
                            inputMode="numeric"
                            className={`${inputClass} w-24`}
                        />
                        <span className="font-normal text-muted">de 1 a 200</span>
                    </label>
                )}
                {credits != null && dailyLimit > 0 && (
                    <p className="text-sm text-muted">
                        {credits >= dailyLimit
                            ? `Com seus ${credits} créditos, dá para uns ${Math.floor(credits / dailyLimit)} dias no ritmo de ${dailyLimit}.`
                            : `Seus ${credits} créditos não cobrem um dia nesse ritmo.`}
                    </p>
                )}
            </section>

            {isAts ? (
                <>
                    <FitScoreCard value={Number(atsValues.fitMinScore || 0)} onChange={(n) => setAtsValues((p) => ({ ...p, fitMinScore: String(n) }))} />

                    <section aria-labelledby="ed-vagas" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
                        <h2 id="ed-vagas" className="font-bold">
                            Que vagas
                        </h2>
                        <AtsParametersForm values={atsValues} onChange={(f, v) => setAtsValues((p) => ({ ...p, [f]: v }))} />
                    </section>
                </>
            ) : (
                <section aria-labelledby="ed-vagas" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
                    <div className="flex items-center justify-between gap-3">
                        <h2 id="ed-vagas" className="font-bold">
                            Que vagas
                        </h2>
                        <Lock size={18} className="text-muted" role="img" aria-label="Não editável" />
                    </div>
                    {params.length > 0 ? (
                        <dl className="flex flex-col gap-3">
                            {params.map(({ label, values }) => (
                                <div key={label} className="flex flex-col gap-1.5">
                                    <dt className="text-xs text-muted">{label}</dt>
                                    <dd className="flex flex-wrap gap-1.5">
                                        {values.map((v) => (
                                            <span key={v} className="rounded-full bg-sunken px-3 py-1 text-sm font-medium">
                                                {v}
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    ) : (
                        <p className="text-sm text-muted">Nenhum filtro configurado nesta campanha.</p>
                    )}
                    <p className="text-sm text-muted">Os filtros de LinkedIn e InfoJobs ainda não podem ser mudados por aqui.</p>
                </section>
            )}

            <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex h-12 w-fit items-center gap-2 rounded-xl px-2 text-sm font-semibold text-rose-400 hover:bg-rose-500/10"
            >
                <Trash2 size={18} aria-hidden /> Excluir campanha
            </button>

            <footer className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-4 sm:mx-0 sm:rounded-2xl sm:border">
                <button
                    type="button"
                    onClick={() => (changes > 0 ? setConfirmDiscard(true) : router.replace(overview))}
                    className="flex h-12 items-center rounded-xl border border-line-strong px-6 font-semibold hover:bg-sunken"
                >
                    Cancelar
                </button>
                <button
                    type="button"
                    onClick={save}
                    disabled={saving}
                    className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {!saving && <Check size={18} aria-hidden />}
                    {saving ? "Salvando..." : "Salvar alterações"}
                </button>
            </footer>

            <ConfirmDialog
                open={confirmDiscard}
                title="Descartar alterações"
                description="Você mudou esta campanha e ainda não salvou. Se sair agora, as mudanças serão perdidas."
                confirmLabel="Descartar"
                cancelLabel="Continuar editando"
                danger
                onCancel={() => setConfirmDiscard(false)}
                onConfirm={() => router.replace(overview)}
            />

            <ConfirmDialog
                open={confirmDelete}
                title="Excluir campanha"
                description="Tem certeza? Jobs e relatórios vinculados serão removidos."
                confirmLabel="Excluir campanha"
                danger
                loading={deleting}
                onCancel={() => setConfirmDelete(false)}
                onConfirm={remove}
            />
        </div>
    );
}
