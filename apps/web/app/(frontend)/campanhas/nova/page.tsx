"use client";

// Nova campanha em 4 passos (canva "Campanha-canal/curriculo/vagas/ativar"):
// onde procurar → currículo → que vagas → ritmo e ativar. Nada é criado antes do último passo.

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BriefcaseBusiness, Check, Cloud, FileText, FlaskConical, Play, Plus, Search, ShieldCheck } from "lucide-react";
import { useCampaigns } from "../../../hooks/use-campaigns";
import { useAbTests } from "../../../hooks/use-ab-tests";
import { useResumes } from "../../../hooks/use-resumes";
import { useCredits } from "../../../hooks/use-credits";
import { useIsMobile } from "../../../hooks/use-is-mobile";
import { AB_TESTS_ENABLED } from "../../../lib/constants/features";
import { atsSeniorityOptions, atsWorkModelOptions } from "../../../lib/constants/campaign-options";
import { resumeLanguageLabels } from "../../../lib/constants/resume-form";
import { SelectField } from "../../../components/atoms/SelectField";
import { LinkedinParametersForm, type LinkedinFormValues } from "../../../components/organisms/LinkedinParametersForm";
import { InfojobsParametersForm, type InfojobsFormValues } from "../../../components/organisms/InfojobsParametersForm";
import { AtsParametersForm, type AtsFormValues } from "../../../components/organisms/AtsParametersForm";
import { FormErrorBanner } from "../../../components/molecules/FormErrorBanner";
import { FitScoreCard } from "../../../components/molecules/FitScoreCard";
import { atsConfigPayload, searchErrors } from "../../../lib/ats-config";
import { ApiError } from "../../../lib/api-client";
import { flattenZodErrorTree, type FieldError } from "../../../lib/format-field-errors";

type CampaignPlatform = "linkedin" | "infojobs" | "ats";
type Step = 1 | 2 | 3 | 4;

const STEPS = ["Onde procurar", "Currículo", "Que vagas", "Ritmo e ativar"] as const;

const STEP_COPY: Record<Step, { title: string; text: string }> = {
    1: { title: "Onde você quer que a gente procure vagas?", text: "Escolha um lugar por campanha. Dá para criar outras campanhas depois." },
    2: { title: "Com qual currículo você quer se candidatar?", text: "É ele que vai anexado nas vagas e usado para preencher os formulários." },
    3: { title: "Que vagas você quer?", text: "Só o cargo é obrigatório. O que você deixar sem marcar vale tudo." },
    4: { title: "Quantas candidaturas por dia?", text: "A campanha para quando chega nesse número e recomeça sozinha no dia seguinte." },
};

const CHANNELS = [
    {
        value: "ats",
        name: "Sites de empresas",
        summary: "Sites de empresas (nuvem)",
        short: "nuvem",
        badge: "Mais fácil para começar",
        description: "Páginas de vagas das próprias empresas. Roda na nuvem: funciona com o computador desligado e pelo celular.",
        needs: "só o seu currículo.",
        icon: <Cloud size={24} />,
        iconClass: "bg-accent-soft text-accent-text",
    },
    {
        value: "linkedin",
        name: "LinkedIn",
        summary: "LinkedIn (app no computador)",
        short: "LinkedIn",
        description: "Usa a sua própria conta do LinkedIn. As candidaturas rodam no app da Apliquefy, no seu computador.",
        needs: "app para computador e Google Chrome.",
        icon: <BriefcaseBusiness size={22} />,
        iconClass: "bg-sky-500/10 text-sky-300",
    },
    {
        value: "infojobs",
        name: "InfoJobs",
        summary: "InfoJobs (app no computador)",
        short: "InfoJobs",
        description: "Usa a sua própria conta do InfoJobs. Também roda no app, no seu computador.",
        needs: "app para computador e Google Chrome.",
        icon: <Search size={22} />,
        iconClass: "bg-orange-500/10 text-orange-300",
    },
] as const satisfies readonly { value: CampaignPlatform; badge?: string; [k: string]: unknown }[];

const PACES = [
    { value: 10, label: "Devagar", hint: "Bom para testar a campanha" },
    { value: 30, label: "Equilibrado", hint: "O meio-termo para a maioria" },
    { value: 50, label: "Intenso", hint: "Para quem tem pressa" },
];

const defaultAtsValues: AtsFormValues = {
    searchTerms: [],
    location: [],
    workModels: [],
    seniorities: [],
    excludeTerms: [],
    atsAllowlist: [],
    fitMinScore: "0", // ADR-07: gate desligado por padrão
    consent: false,
};

const defaultLinkedinValues: LinkedinFormValues = {
    searchTerms: [],
    location: [],
    sortBy: "relevant",
    datePosted: "past_week",
    experienceLevel: "mid_senior",
    jobType: "full_time",
    remoteFilter: "remote",
};

const defaultInfojobsValues: InfojobsFormValues = {
    searchTerms: [],
    locationState: "sao_paulo",
    radius: "km_25",
    salary: "brl_5000",
    datePosted: "ultima_semana",
    workModel: "hibrido",
    area: "informatica_ti_telecomunicacoes",
    contract: "clt",
    shift: "periodo_integral",
    seniority: "analista",
    pcd: "",
};

const inputClass =
    "h-12 w-full rounded-xl border border-line-strong bg-sunken px-4 text-sm text-fg outline-none transition placeholder:text-slate-500 focus:border-accent";

export default function NewCampaignPage() {
    return (
        <Suspense fallback={null}>
            <NewCampaignWizard />
        </Suspense>
    );
}

function NewCampaignWizard() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { resumes, isLoading: isLoadingResumes } = useResumes();
    const { createLinkedinCampaign, createInfojobsCampaign, createAtsCampaign, activateCampaign } = useCampaigns();
    const { createAbTest } = useAbTests();
    const { balance } = useCredits();
    const isMobile = useIsMobile();

    const [step, setStep] = useState<Step>(1);
    const [abTest, setAbTest] = useState(() => AB_TESTS_ENABLED && searchParams.get("ab") === "1");
    // Vindo de ?ab=1 começa em LinkedIn: A/B não existe para a nuvem.
    const [platform, setPlatform] = useState<CampaignPlatform>(() => (abTest ? "linkedin" : "ats"));
    const [resumeId, setResumeId] = useState("");
    const [resumeBId, setResumeBId] = useState("");
    const [hypothesis, setHypothesis] = useState("");
    const [campaignName, setCampaignName] = useState("");
    const [dailyLimit, setDailyLimit] = useState(30);
    const [customPace, setCustomPace] = useState(false);
    const [linkedinValues, setLinkedinValues] = useState<LinkedinFormValues>(defaultLinkedinValues);
    const [infojobsValues, setInfojobsValues] = useState<InfojobsFormValues>(defaultInfojobsValues);
    const [atsValues, setAtsValues] = useState<AtsFormValues>(defaultAtsValues);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [apiErrors, setApiErrors] = useState<FieldError[]>([]);
    const [localError, setLocalError] = useState<string | null>(null);
    const localErrorRef = useRef<HTMLDivElement>(null);

    // Celular: só a nuvem (LinkedIn/InfoJobs rodam no app desktop).
    useEffect(() => {
        if (isMobile) setPlatform("ats");
    }, [isMobile]);
    useEffect(() => {
        if (localError) localErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, [localError]);
    // Um currículo só: já vem marcado.
    useEffect(() => {
        if (!resumeId && resumes.length === 1 && resumes[0]) setResumeId(resumes[0].id);
    }, [resumes, resumeId]);

    const blocked = (p: CampaignPlatform) => isMobile === true && p !== "ats";
    const isAts = platform === "ats";
    const isAbTest = abTest && !isAts; // A/B ainda não existe para a nuvem
    const channel = CHANNELS.find((c) => c.value === platform) ?? CHANNELS[0];
    const terms = isAts ? atsValues.searchTerms : platform === "linkedin" ? linkedinValues.searchTerms : infojobsValues.searchTerms;
    const resumeTitle = (id: string) => resumes.find((r) => r.id === id)?.title;
    const fit = Number(atsValues.fitMinScore || 0);

    function stepErrors(s: Step): FieldError[] {
        const errors: FieldError[] = [];
        if (s === 2) {
            if (!resumeId) errors.push({ path: "resumeId", label: isAbTest ? "Currículo A" : "Currículo", message: "Escolha um currículo" });
            if (isAbTest && !resumeBId) errors.push({ path: "resumeBId", label: "Currículo B", message: "Escolha o segundo currículo" });
            if (isAbTest && resumeBId && resumeBId === resumeId)
                errors.push({ path: "resumeBId", label: "Currículo B", message: "Escolha um currículo diferente do A" });
        }
        if (s === 3) {
            errors.push(...searchErrors(terms, isAts ? atsValues.location : platform === "linkedin" ? linkedinValues.location : [], isAts ? { excludeTerms: atsValues.excludeTerms } : undefined));
        }
        if (s === 4) {
            if (campaignName.trim().length < 3) errors.push({ path: "name", label: "Nome da campanha", message: "Use ao menos 3 caracteres" });
            if (!(dailyLimit >= 1 && dailyLimit <= 200))
                errors.push({ path: "dailyLimit", label: "Candidaturas por dia", message: "Informe um número de 1 a 200" });
            if (isAts && fit > 100) errors.push({ path: "fitMinScore", label: "Nota mínima", message: "Use um valor de 0 a 100" });
            if (isAts && !atsValues.consent) errors.push({ path: "consent", label: "Autorização", message: "Autorize o envio pela nuvem" });
        }
        return errors;
    }

    function goTo(next: Step) {
        setApiErrors([]);
        setLocalError(null);
        if (next === 4 && !campaignName.trim() && terms[0]) setCampaignName(`${terms[0]} — ${channel.short}`);
        setStep(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function next() {
        const errors = stepErrors(step);
        if (errors.length) return setApiErrors(errors);
        goTo((step + 1) as Step);
    }

    async function submit(activate: boolean) {
        setLocalError(null);
        const errors = ([2, 3, 4] as Step[]).flatMap(stepErrors);
        if (errors.length) return setApiErrors(errors);
        setApiErrors([]);

        const linkedinConfig = {
            searchTerms: linkedinValues.searchTerms.join(", "),
            locationTerm: linkedinValues.location.join(", ") || undefined,
            sortBy: linkedinValues.sortBy,
            datePosted: linkedinValues.datePosted,
            expLevel: [linkedinValues.experienceLevel],
            jobType: [linkedinValues.jobType],
            remoteFilter: [linkedinValues.remoteFilter],
        };
        const infojobsConfig = {
            searchTerms: infojobsValues.searchTerms.join(", "),
            locationState: infojobsValues.locationState,
            kmDeVoce: infojobsValues.radius,
            salaryFilter: infojobsValues.salary,
            datePosted: infojobsValues.datePosted,
            workModels: [infojobsValues.workModel],
            jobAreas: [infojobsValues.area],
            contractTypes: [infojobsValues.contract],
            workSchedules: [infojobsValues.shift],
            seniorityLevels: [infojobsValues.seniority],
            pcdTypes: infojobsValues.pcd ? [infojobsValues.pcd] : [],
        };

        setIsSubmitting(true);
        try {
            if (isAbTest) {
                const base = { name: campaignName, resumeAId: resumeId, resumeBId, dailyLimit, hypothesis: hypothesis.trim() || undefined };
                if (platform === "linkedin") await createAbTest({ ...base, platform: "linkedin", linkedinConfig });
                else await createAbTest({ ...base, platform: "infojobs", infojobsConfig });
                router.push("/campanhas?tab=ab");
                return;
            }

            const created = isAts
                ? await createAtsCampaign({
                      name: campaignName,
                      resumeId,
                      dailyLimit,
                      consent: atsValues.consent,
                      atsConfig: atsConfigPayload(atsValues),
                  })
                : platform === "linkedin"
                  ? await createLinkedinCampaign({ name: campaignName, resumeId, platform: "linkedin", dailyLimit, linkedinConfig })
                  : await createInfojobsCampaign({ name: campaignName, resumeId, platform: "infojobs", dailyLimit, infojobsConfig });

            // A campanha nasce inativa; se ativar falhar (ex.: sem crédito), ela fica salva e o toast explica.
            if (activate && created.id) await activateCampaign(created.id).catch(() => undefined);
            router.push("/campanhas");
        } catch (error) {
            if (error instanceof ApiError && error.status === 400 && error.details) {
                const fieldErrors = flattenZodErrorTree(error.details);
                if (fieldErrors.length) return setApiErrors(fieldErrors);
            }
            setLocalError(error instanceof ApiError ? error.message : "Falha de comunicação com o servidor");
        } finally {
            setIsSubmitting(false);
        }
    }

    const label = (options: readonly { label: string; value: string }[], picked: string[]) =>
        picked.length ? options.filter((o) => picked.includes(o.value)).map((o) => o.label).join(", ") : "Todos";

    const summary: { term: string; value?: ReactNode }[] = [
        { term: "Onde procurar", value: channel.summary },
        {
            term: "Currículo",
            value: isAbTest
                ? resumeId && resumeBId && `A: ${resumeTitle(resumeId)} · B: ${resumeTitle(resumeBId)}`
                : resumeTitle(resumeId),
        },
        {
            term: "Que vagas",
            value: terms.length ? (
                <>
                    {terms.join(", ")}
                    {isAts && (
                        <span className="block font-normal text-muted">
                            {label(atsWorkModelOptions, atsValues.workModels)} · {label(atsSeniorityOptions, atsValues.seniorities)}
                        </span>
                    )}
                </>
            ) : undefined,
        },
        { term: "Candidaturas por dia", value: step === 4 ? `${dailyLimit} por dia${isAts && fit > 0 ? ` · nota mínima ${fit}` : ""}` : undefined },
    ];

    const credits = balance?.balance;

    return (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 text-fg">
            <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
                <span className="font-semibold">Nova campanha</span>
                <ol aria-label="Etapas" className="flex flex-wrap items-center gap-2">
                    {STEPS.map((name, i) => {
                        const n = (i + 1) as Step;
                        const done = n < step;
                        const current = n === step;
                        const content = (
                            <>
                                <span
                                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs transition-colors duration-base ease-motion ${
                                        done ? "bg-emerald-500/15 text-emerald-400" : current ? "animate-pop bg-accent text-white" : "border border-line-strong text-muted"
                                    }`}
                                >
                                    {done ? <Check size={14} strokeWidth={3} aria-label="Concluído" className="animate-pop" /> : n}
                                </span>
                                <span className={current ? "" : "sr-only md:not-sr-only"}>{name}</span>
                            </>
                        );
                        return (
                            <li key={name} aria-current={current ? "step" : undefined} className="flex items-center gap-2">
                                {i > 0 && (
                                    <span aria-hidden className="relative h-px w-4 overflow-hidden bg-line-strong">
                                        <span
                                            className={`absolute inset-0 origin-left bg-accent transition-transform duration-slow ease-motion ${n <= step ? "scale-x-100" : "scale-x-0"}`}
                                        />
                                    </span>
                                )}
                                {done ? (
                                    <button type="button" onClick={() => goTo(n)} className="flex h-9 items-center gap-2 rounded-full pl-1.5 pr-3 text-sm hover:bg-sunken">
                                        {content}
                                    </button>
                                ) : (
                                    <span
                                        className={`flex h-9 items-center gap-2 rounded-full pl-1.5 pr-3 text-sm transition-colors duration-base ease-motion ${
                                            current ? "bg-accent-soft font-semibold text-accent-text" : "text-muted"
                                        }`}
                                    >
                                        {content}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ol>
                <Link href="/campanhas" className="flex h-11 items-center px-2 text-sm font-semibold text-accent-text">
                    Cancelar
                </Link>
            </header>

            <div className="flex flex-wrap items-start gap-8">
                <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
                    <div key={step} className="flex animate-slide-up flex-col gap-6">
                    <div className="space-y-2">
                        <p className="text-sm font-semibold text-accent-text">Passo {step} de 4</p>
                        <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">{STEP_COPY[step].title}</h1>
                        <p className="text-muted">{STEP_COPY[step].text}</p>
                    </div>

                    <FormErrorBanner errors={apiErrors} />
                    {localError && (
                        <div ref={localErrorRef} role="alert" className="animate-slide-up rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                            {localError}
                        </div>
                    )}

                    {step === 1 && (
                        <>
                            {isMobile && (
                                <div role="note" className="rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
                                    <strong>Você está no celular.</strong> Daqui, as candidaturas vão pela nuvem. Para LinkedIn ou InfoJobs, use o app no
                                    computador.{" "}
                                    <Link href="/desktop" className="font-semibold text-accent-text underline">
                                        Baixar o app desktop →
                                    </Link>
                                </div>
                            )}
                            <div role="radiogroup" aria-label="Onde procurar" className="flex flex-col gap-3">
                                {CHANNELS.map((c) => (
                                    <Choice
                                        key={c.value}
                                        checked={platform === c.value}
                                        disabled={blocked(c.value)}
                                        onSelect={() => setPlatform(c.value)}
                                    >
                                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${c.iconClass}`}>{c.icon}</span>
                                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                                            <span className="flex flex-wrap items-center gap-2">
                                                <span className="text-lg font-bold">{c.name}</span>
                                                {"badge" in c && (
                                                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                                                        {c.badge}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-sm text-muted">{c.description}</span>
                                            {abTest && c.value === "ats" && (
                                                <span className="text-sm font-semibold text-orange-400">Teste A/B não vale para a nuvem.</span>
                                            )}
                                            <span className="text-sm">
                                                <strong className="font-semibold">Você precisa de:</strong> {c.needs}
                                            </span>
                                        </span>
                                    </Choice>
                                ))}
                            </div>
                            <p className="text-sm text-muted">Gupy, Sólides e Workday estão chegando em breve.</p>
                        </>
                    )}

                    {step === 2 &&
                        (isLoadingResumes ? (
                            <div role="status" aria-label="Carregando currículos" className="flex flex-col gap-3">
                                {[0, 1, 2].map((i) => (
                                    <div key={i} aria-hidden className="flex h-[90px] animate-pulse items-center gap-4 rounded-2xl border border-line bg-sunken p-5">
                                        <div className="h-12 w-12 shrink-0 rounded-xl bg-overlay" />
                                        <div className="flex flex-1 flex-col gap-2">
                                            <div className="h-4 w-1/2 rounded bg-overlay" />
                                            <div className="h-3 w-1/3 rounded bg-overlay" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : resumes.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
                                <p className="text-lg font-semibold">Você ainda não tem currículo.</p>
                                <p className="mt-2 text-sm text-muted">Crie ou importe um e depois volte para criar a campanha.</p>
                                <Link
                                    href="/curriculos/novo"
                                    className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hover"
                                >
                                    Criar ou importar currículo
                                </Link>
                            </div>
                        ) : (
                            <>
                                {isAbTest && <p className="text-sm font-semibold">Currículo A</p>}
                                <div role="radiogroup" aria-label="Currículo" className="flex animate-fade-in flex-col gap-3">
                                    {resumes.map((r) => (
                                        <Choice key={r.id} checked={resumeId === r.id} onSelect={() => setResumeId(r.id)}>
                                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                                                <FileText size={22} />
                                            </span>
                                            <span className="flex min-w-0 flex-1 flex-col gap-1">
                                                <span className="font-bold">{r.title}</span>
                                                <span className="text-sm text-muted">
                                                    {[r.language && resumeLanguageLabels[r.language], r.isDefault && "Padrão"].filter(Boolean).join(" · ") || "Currículo"}
                                                </span>
                                            </span>
                                        </Choice>
                                    ))}
                                </div>
                                <Link
                                    href="/curriculos/novo"
                                    className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface text-sm font-semibold text-accent-text"
                                >
                                    <Plus size={18} /> Criar ou importar outro currículo
                                </Link>

                                {AB_TESTS_ENABLED && !isAts && (
                                    <div className="space-y-4 rounded-2xl border border-line-strong bg-sunken p-4">
                                        <label className="flex cursor-pointer items-start justify-between gap-4">
                                            <span className="flex items-start gap-3">
                                                <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-500/10 text-fuchsia-300">
                                                    <FlaskConical size={18} />
                                                </span>
                                                <span>
                                                    <span className="block text-sm font-semibold">Teste A/B</span>
                                                    <span className="mt-1 block max-w-xl text-xs text-muted">
                                                        Cria duas campanhas iguais com currículos diferentes para comparar qual rende mais.
                                                    </span>
                                                </span>
                                            </span>
                                            <input
                                                type="checkbox"
                                                checked={abTest}
                                                onChange={(event) => setAbTest(event.target.checked)}
                                                className="relative mt-1 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong transition before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition checked:bg-accent checked:before:translate-x-4"
                                            />
                                        </label>
                                        {abTest && (
                                            <div className="grid animate-slide-up gap-4 border-t border-line pt-4 lg:grid-cols-2">
                                                <label className="block space-y-2">
                                                    <span className="text-sm font-medium">Currículo B</span>
                                                    <SelectField
                                                        value={resumeBId}
                                                        onChange={setResumeBId}
                                                        options={resumes.filter((r) => r.id !== resumeId).map((r) => ({ label: r.title, value: r.id }))}
                                                        placeholder="Selecione o segundo currículo..."
                                                    />
                                                </label>
                                                <label className="block space-y-2">
                                                    <span className="text-sm font-medium">Hipótese (opcional)</span>
                                                    <input
                                                        value={hypothesis}
                                                        onChange={(event) => setHypothesis(event.target.value.slice(0, 200))}
                                                        placeholder="Ex.: currículo enxuto responde mais que o detalhado"
                                                        className={inputClass}
                                                    />
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        ))}

                    {step === 3 && (
                        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
                            {isAts ? (
                                <AtsParametersForm values={atsValues} onChange={(f, v) => setAtsValues((p) => ({ ...p, [f]: v }))} />
                            ) : platform === "linkedin" ? (
                                <LinkedinParametersForm values={linkedinValues} onChange={(f, v) => setLinkedinValues((p) => ({ ...p, [f]: v }))} />
                            ) : (
                                <InfojobsParametersForm values={infojobsValues} onChange={(f, v) => setInfojobsValues((p) => ({ ...p, [f]: v }))} />
                            )}
                        </div>
                    )}

                    {step === 4 && (
                        <>
                            <div role="radiogroup" aria-label="Candidaturas por dia" className="grid gap-3 sm:grid-cols-3">
                                {PACES.map((p) => (
                                    <Choice
                                        key={p.value}
                                        checked={!customPace && dailyLimit === p.value}
                                        onSelect={() => {
                                            setCustomPace(false);
                                            setDailyLimit(p.value);
                                        }}
                                        column
                                    >
                                        <span className="text-4xl font-extrabold leading-none">{p.value}</span>
                                        <span className="text-sm text-muted">por dia</span>
                                        <span className="mt-1.5 font-bold">{p.label}</span>
                                        <span className="text-sm text-muted">{p.hint}</span>
                                    </Choice>
                                ))}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                {customPace ? (
                                    <label className="flex items-center gap-3 text-sm font-semibold">
                                        Outro número
                                        <input
                                            autoFocus
                                            value={dailyLimit || ""}
                                            onChange={(event) => setDailyLimit(Math.min(200, Number(event.target.value.replace(/\D/g, "").slice(0, 3))))}
                                            inputMode="numeric"
                                            className={`${inputClass} w-24`}
                                        />
                                    </label>
                                ) : (
                                    <button type="button" onClick={() => setCustomPace(true)} className="h-11 px-2 text-sm font-semibold text-accent-text">
                                        Outro número
                                    </button>
                                )}
                                {credits != null && dailyLimit > 0 && (
                                    <span className="text-sm text-muted">
                                        {credits >= dailyLimit
                                            ? `Com seus ${credits} créditos, dá para uns ${Math.floor(credits / dailyLimit)} dias no ritmo de ${dailyLimit}.`
                                            : `Seus ${credits} créditos não cobrem um dia nesse ritmo.`}
                                    </span>
                                )}
                            </div>

                            <label className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-5">
                                <span className="text-sm font-semibold">Nome da campanha</span>
                                <input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} className={inputClass} />
                                <span className="text-xs text-muted">Só para você reconhecer depois.</span>
                            </label>

                            {isAts && (
                                <>
                                    <FitScoreCard value={fit} onChange={(n) => setAtsValues((p) => ({ ...p, fitMinScore: String(n) }))} />

                                    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
                                        <div className="flex items-start gap-3.5">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-300">
                                                <ShieldCheck size={20} />
                                            </span>
                                            <div className="space-y-1.5">
                                                <h3 className="font-semibold">Autorize o envio pela nuvem</h3>
                                                <p className="text-sm text-muted">
                                                    Como esta campanha roda sem o seu computador, um navegador na nuvem, operado pela Apliquefy e pela
                                                    Browserbase, envia o seu currículo para as vagas. A sessão é encerrada ao fim de cada candidatura.
                                                </p>
                                            </div>
                                        </div>
                                        <label className="flex cursor-pointer items-start gap-3 text-sm">
                                            <input
                                                type="checkbox"
                                                checked={atsValues.consent}
                                                onChange={(event) => setAtsValues((p) => ({ ...p, consent: event.target.checked }))}
                                                className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--c-accent))]"
                                            />
                                            <span>Aceito o envio pelo navegador na nuvem.</span>
                                        </label>
                                    </div>
                                </>
                            )}
                        </>
                    )}
                    </div>
                </div>

                <aside aria-label="Resumo da campanha" className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
                    <h2 className="font-bold">Sua campanha</h2>
                    <dl className="flex flex-col gap-3.5">
                        {summary.map((item) => (
                            <div key={item.term} className="flex flex-col gap-0.5">
                                <dt className="text-xs text-muted">{item.term}</dt>
                                <dd className={item.value ? "font-semibold" : "text-muted"}>{item.value || "A escolher"}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="border-t border-line pt-4 text-xs text-muted">Nada é enviado até você ativar no último passo.</p>
                </aside>
            </div>

            <footer className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-4 sm:mx-0 sm:rounded-2xl sm:border">
                <button
                    type="button"
                    onClick={() => (step === 1 ? router.push("/campanhas") : goTo((step - 1) as Step))}
                    className="h-12 rounded-xl border border-line-strong px-6 font-semibold hover:bg-sunken"
                >
                    Voltar
                </button>
                {step < 4 ? (
                    <button
                        type="button"
                        onClick={next}
                        className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-7 font-semibold text-white hover:bg-accent-hover"
                    >
                        Continuar <ArrowRight size={18} />
                    </button>
                ) : (
                    <div className="flex flex-wrap items-center gap-3">
                        {!isAbTest && (
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => submit(false)}
                                className="h-12 px-4 font-semibold text-accent-text disabled:opacity-60"
                            >
                                Salvar sem ativar
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => submit(true)}
                            className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSubmitting ? "Criando..." : isAbTest ? "Criar Teste A/B" : "Ativar campanha"}
                            {!isSubmitting && !isAbTest && <Play size={16} />}
                        </button>
                    </div>
                )}
            </footer>
        </section>
    );
}

function Choice({
    checked,
    disabled,
    onSelect,
    column,
    children,
}: {
    checked: boolean;
    disabled?: boolean;
    onSelect: () => void;
    column?: boolean;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={disabled || undefined}
            onClick={() => !disabled && onSelect()}
            className={`relative flex w-full gap-4 rounded-2xl bg-surface p-5 pr-14 text-left transition duration-base ease-motion ${column ? "flex-col gap-1.5" : "items-start"} ${
                checked ? "border-2 border-accent p-[19px] pr-[55px] shadow-[0_0_0_4px_rgb(var(--c-accent-soft))]" : "border border-line-strong hover:border-accent"
            } ${disabled ? "cursor-not-allowed opacity-50 grayscale" : ""}`}
        >
            {children}
            <span
                aria-hidden
                className={`absolute right-5 top-5 h-[22px] w-[22px] rounded-full bg-surface ${checked ? "border-[7px] border-accent" : "border-2 border-line-strong"}`}
            />
        </button>
    );
}
