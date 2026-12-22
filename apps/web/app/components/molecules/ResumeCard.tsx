"use client";

import Link from "next/link";
import { useRef } from "react";
import { Download, FileText, Pencil, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "../../lib/date";
import { getResumeMeta } from "../../lib/helpers/resume";
import { downloadResumePdf } from "../../lib/resume-pdf";
import type { Resume } from "../../types/resume";

export function ResumeCard({
    resume,
    onDelete,
    index = 0,
    leaving = false,
}: {
    resume: Resume;
    onDelete: (resume: Resume) => void;
    /** posição na lista: escalona a entrada (só ao montar) */
    index?: number;
    /** saindo da lista (exclusão): fade-out */
    leaving?: boolean;
}) {
    // se a exclusão falhar o card volta com fade-in suave, sem refazer a entrada em slide-up
    const hadLeft = useRef(false);
    if (leaving) hadLeft.current = true;
    const meta = getResumeMeta(resume);
    const isSynced = meta.status === "synced";

    return (
        <article
            style={{ "--i": hadLeft.current ? 0 : Math.min(index, 8) } as React.CSSProperties}
            className={`${leaving ? "animate-fade-out" : hadLeft.current ? "animate-fade-in" : "animate-slide-up"} group relative flex cursor-pointer overflow-hidden rounded-xl sm:min-h-[220px] sm:rounded-2xl border border-line bg-surface transition-[color,background-color,border-color,transform] duration-base ease-motion hover:border-accent/50 hover:bg-raised active:scale-[0.99]`}
        >
            <div className="flex min-w-0 flex-1 flex-col justify-between p-4 sm:p-6">
                <div>
                    <div className="mb-3 flex items-start sm:mb-5 justify-between gap-4">
                        <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                                isSynced
                                    ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                                    : "border border-amber-500/20 bg-amber-500/10 text-amber-300"
                            }`}
                        >
                            {isSynced ? "Synced" : "Draft"}
                        </span>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => onDelete(resume)}
                                aria-label={`Excluir ${resume.title}`}
                                className="relative z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-500 hover:bg-rose-600 hover:text-fg"
                            >
                                <Trash2 size={17} />
                            </button>
                        </div>
                    </div>

                    <h2 className="line-clamp-2 break-words text-lg font-semibold text-fg sm:text-xl">
                        {/* ponytail: stretched link — o ::after cobre o card; controles internos ficam em z-10 */}
                        <Link
                            href={`/curriculos/${resume.id}`}
                            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent sm:focus-visible:after:rounded-2xl"
                        >
                            {resume.title}
                        </Link>
                    </h2>
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-400">
                        <span className="font-medium text-sky-300">{meta.role}</span>
                        <span className="text-slate-600">•</span>
                        <span>{meta.location}</span>
                    </div>
                    <p className="mt-3 text-sm text-slate-500">
                        Editado {formatDistanceToNow(resume.createdAt)}
                    </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:flex sm:items-center">
                    <Link
                        href={`/curriculos/${resume.id}/editar`}
                        className="relative z-10 inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-400/30 bg-blue-500/15 px-4 text-sm font-semibold text-blue-300 transition hover:border-blue-500 hover:bg-blue-600 hover:text-fg"
                    >
                        <Pencil size={15} />
                        Editar<span className="hidden sm:inline"> currículo</span>
                    </Link>
                    <button
                        type="button"
                        onClick={() => downloadResumePdf(resume)}
                        className="relative z-10 inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-line-strong bg-raised px-4 text-sm font-semibold text-fg transition hover:border-line-strong hover:bg-overlay"
                    >
                        <Download size={15} />
                        <span className="hidden sm:inline">Baixar </span>PDF
                    </button>
                </div>
            </div>

            <div className="hidden w-44 shrink-0 border-l border-line bg-[radial-gradient(circle_at_top,rgb(var(--c-accent-soft)),transparent_55%)] bg-sunken lg:flex lg:items-center lg:justify-center">
                <div className="rounded-2xl border border-line-strong bg-sunken/80 px-5 py-6 text-center">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Currículo
                    </p>
                    <FileText className="mx-auto mt-3 h-12 w-12 text-slate-600" />
                </div>
            </div>
        </article>
    );
}
