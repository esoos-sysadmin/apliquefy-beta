"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, Loader2, PenLine, Sparkles, Upload } from "lucide-react";
import { emptyResumeForm, RESUME_IMPORT_STORAGE_KEY } from "../../../lib/constants/resume-form";
import { ResumeEditor } from "../../../components/organisms/ResumeEditor";
import { useFileDrop } from "../../../hooks/use-file-drop";
import { useResumes } from "../../../hooks/use-resumes";
import type { ResumeFormData } from "../../../types/resume-form";

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Step = "choose" | "import" | "reading";
type Draft = { form: ResumeFormData; imported: boolean };

export default function NovoResumePage() {
    // undefined = ainda lendo o sessionStorage; null = sem rascunho, mostra a escolha
    const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
    const [step, setStep] = useState<Step>("choose");
    const [fileName, setFileName] = useState("");
    const [readProgress, setReadProgress] = useState(0);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { importResume } = useResumes();

    // Veio do "Importar" da lista de currículos: consome o rascunho uma única vez. Fica no
    // efeito (não no useState inicial) porque sessionStorage não existe no render do servidor.
    useEffect(() => {
        const raw = sessionStorage.getItem(RESUME_IMPORT_STORAGE_KEY);
        sessionStorage.removeItem(RESUME_IMPORT_STORAGE_KEY);
        if (!raw) return setDraft(null);
        try {
            setDraft({ form: { ...emptyResumeForm, ...(JSON.parse(raw) as ResumeFormData) }, imported: true });
        } catch {
            setDraft(null); // rascunho corrompido: volta para a escolha
        }
    }, []);

    // barra do "lendo": sem progresso real da API, avança em direção a 92% e desacelera
    useEffect(() => {
        if (step !== "reading") return;
        setReadProgress(6);
        const id = setInterval(() => setReadProgress((p) => p + (92 - p) * 0.08), 500);
        return () => clearInterval(id);
    }, [step]);

    async function importFile(file: File) {
        if (step === "reading") return;
        setFileName(file.name);
        setStep("reading");
        try {
            const form = await importResume(file);
            setDraft({ form: { ...emptyResumeForm, ...form }, imported: true });
        } catch {
            // handleClientError no hook já mostrou o toast; deixa tentar outro arquivo
            setStep("import");
        }
    }

    // arrastar funciona tanto na escolha quanto na área de importar
    const isDragging = useFileDrop((file) => void importFile(file), draft === null && step !== "reading");

    if (draft === undefined) return null;

    if (draft) {
        return (
            <ResumeEditor
                initial={{ form: draft.form, template: "harvard", language: "pt" }}
                notice={
                    draft.imported && (
                        <div style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 12, border: "1px solid rgb(var(--c-sky-400) / 0.3)", background: "rgb(var(--c-sky-400) / 0.1)", color: "rgb(var(--c-sky-300))", fontSize: 14 }}>
                            Dados preenchidos a partir do seu arquivo pela IA. Revise tudo antes de salvar — datas e contatos costumam precisar de ajuste.
                        </div>
                    )
                }
            />
        );
    }

    const startBlank = () => setDraft({ form: emptyResumeForm, imported: false });

    return (
        <section className="mx-auto flex w-full max-w-4xl flex-col gap-7 text-fg">
            <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    // limpa antes do await: reenviar o mesmo arquivo depois de erro precisa disparar onChange
                    event.target.value = "";
                    if (file) void importFile(file);
                }}
            />

            {/* sempre montado: opacity/visibility transicionam a entrada e a saída (visibility some do foco/leitor) */}
            <div
                aria-hidden={!isDragging}
                className={`pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-sunken/85 px-4 backdrop-blur-sm transition-[opacity,visibility] duration-base ease-motion ${
                    isDragging ? "visible opacity-100" : "invisible opacity-0"
                }`}
            >
                <div
                    className={`flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent/60 bg-surface px-5 py-10 text-center transition-transform duration-base ease-motion ${
                        isDragging ? "scale-100" : "scale-95"
                    }`}
                >
                    <Upload size={34} className="text-accent-text" />
                    <p className="text-lg font-semibold">Solte para importar</p>
                    <p className="text-sm text-muted">PDF ou DOCX, até 10 MB</p>
                </div>
            </div>

            <Link href="/curriculos" className="inline-flex h-11 items-center gap-2 self-start text-sm font-semibold text-accent-text hover:underline">
                <ArrowLeft size={18} aria-hidden />
                Meus currículos
            </Link>

            {step === "choose" && (
                <div key="choose" className="flex animate-slide-up flex-col gap-7">
                    <header className="flex flex-col gap-2.5">
                        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">Como você quer começar?</h1>
                        <p className="max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
                            Já tem um currículo pronto? Importe e a gente preenche tudo para você. Se não tiver, monte o seu aqui mesmo.
                        </p>
                    </header>

                    <div className="flex flex-wrap items-stretch gap-4 sm:gap-6">
                        <section aria-labelledby="op-importar" className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-2xl border-2 border-accent bg-surface p-5 sm:gap-[18px] sm:p-7">
                            <div className="flex items-start justify-between gap-3">
                                <div aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                                    <Upload size={24} />
                                </div>
                                <span className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-semibold text-white">Mais rápido</span>
                            </div>
                            <div className="flex flex-col gap-2">
                                <h2 id="op-importar" className="text-xl font-bold sm:text-[22px]">Importar meu currículo</h2>
                                <p className="text-[15px] leading-relaxed text-muted">
                                    Envie o arquivo que você já tem. A IA lê e preenche o formulário, e você só revisa antes de salvar.
                                </p>
                            </div>
                            <ul className="flex flex-col gap-2 text-sm">
                                <li className="flex items-center gap-2"><Check size={16} className="text-emerald-400" aria-hidden />PDF ou DOCX, até 10 MB</li>
                                <li className="flex items-center gap-2"><Check size={16} className="text-emerald-400" aria-hidden />Pronto em menos de 1 minuto</li>
                            </ul>
                            <button
                                type="button"
                                onClick={() => setStep("import")}
                                className="mt-auto inline-flex h-12 items-center justify-center gap-2.5 rounded-[10px] bg-accent px-6 text-base font-semibold text-white transition-colors hover:bg-accent-hover"
                            >
                                Importar currículo existente
                                <ArrowRight size={18} aria-hidden />
                            </button>
                        </section>

                        <section aria-labelledby="op-criar" className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:gap-[18px] sm:p-7">
                            <div aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl bg-overlay text-fg">
                                <PenLine size={24} />
                            </div>
                            <div className="flex flex-col gap-2">
                                <h2 id="op-criar" className="text-xl font-bold sm:text-[22px]">Criar meu currículo</h2>
                                <p className="text-[15px] leading-relaxed text-muted">
                                    Preencha seus dados, experiências e formação no formulário. Bom para quem ainda não tem currículo ou quer começar do zero.
                                </p>
                            </div>
                            <ul className="flex flex-col gap-2 text-sm">
                                <li className="flex items-center gap-2"><Clock size={16} className="text-muted" aria-hidden />Leva uns 10 minutos</li>
                                <li className="flex items-center gap-2"><Sparkles size={16} className="text-muted" aria-hidden />A IA ajuda a melhorar depois</li>
                            </ul>
                            <button
                                type="button"
                                onClick={startBlank}
                                className="mt-auto inline-flex h-12 items-center justify-center rounded-[10px] border border-line-strong bg-surface px-6 text-base font-semibold text-fg transition-colors hover:bg-raised"
                            >
                                Criar meu currículo
                            </button>
                        </section>
                    </div>

                    <p className="text-sm leading-relaxed text-muted">
                        Importou e algo veio errado? Tudo fica editável antes de salvar, e você pode mudar depois quando quiser.
                    </p>
                </div>
            )}

            {step === "import" && (
                <div key="import" className="flex animate-slide-up flex-col gap-7">
                    <header className="flex flex-col gap-2.5">
                        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">Importe seu currículo</h1>
                        <p className="max-w-2xl text-base leading-relaxed text-muted sm:text-[17px]">
                            A IA lê o arquivo e abre o formulário já preenchido. Nada é salvo antes de você revisar.
                        </p>
                    </header>

                    <div className="flex flex-col items-center gap-4 rounded-[20px] border-2 border-dashed border-accent/50 bg-surface px-4 py-10 text-center sm:px-8 sm:py-14">
                        <div aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                            <Upload size={30} />
                        </div>
                        <p className="hidden text-[22px] font-bold sm:block">Arraste seu currículo para cá</p>
                        <p className="hidden text-[15px] text-muted sm:block">ou</p>
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex h-12 w-full items-center justify-center rounded-[10px] bg-accent px-7 text-base font-semibold text-white transition-colors hover:bg-accent-hover sm:w-auto"
                        >
                            Escolher arquivo
                        </button>
                        <p className="text-sm text-muted">PDF ou DOCX, até 10 MB</p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button type="button" onClick={() => setStep("choose")} className="inline-flex h-11 items-center gap-2 px-1 text-sm font-semibold text-accent-text hover:underline">
                            <ArrowLeft size={18} aria-hidden />
                            Voltar às opções
                        </button>
                        <button type="button" onClick={startBlank} className="px-1 py-3 text-sm font-semibold text-accent-text hover:underline">
                            Prefiro criar do zero
                        </button>
                    </div>
                </div>
            )}

            {step === "reading" && (
                <div key="reading" role="status" aria-live="polite" className="flex animate-fade-in flex-col gap-7">
                    <header className="flex flex-col gap-2.5">
                        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">Lendo seu currículo…</h1>
                        <p className="text-base leading-relaxed text-muted sm:text-[17px]">Leva alguns segundos. Não feche esta aba.</p>
                    </header>
                    <div className="flex max-w-xl flex-col gap-5 rounded-[20px] border border-line bg-surface p-6 sm:p-8">
                        <div className="flex items-center gap-3.5">
                            <Loader2 size={28} className="flex-none animate-spin text-accent-text" aria-hidden />
                            <div className="flex min-w-0 flex-col">
                                <span className="truncate text-[15px] font-semibold">{fileName}</span>
                                <span className="text-[13px] text-muted">A IA está separando experiências, formação e habilidades</span>
                            </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-overlay">
                            <div className="h-full rounded-full bg-accent transition-[width] duration-slow ease-motion" style={{ width: `${readProgress}%` }} />
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
