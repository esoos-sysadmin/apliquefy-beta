/* eslint-disable @next/next/no-img-element -- SVGs estáticos da marca (mesmo padrão do SidebarLogo) */
// Casca das telas de entrada (/login, /cadastro): painel de marca escuro "tech" à esquerda no desktop,
// faixa curta com a logo no topo no mobile. Sem hooks: serve a páginas server e client.
// Cores fixas de propósito: o painel é identidade da marca nos dois temas (como a /lp).
import type { CSSProperties, ReactNode } from "react";

const i = (n: number) => ({ "--i": n }) as CSSProperties;

const NOISE =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
const GRID = "linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)";
const FADE = "radial-gradient(ellipse 80% 70% at 40% 40%, #000 25%, transparent 78%)";

/** Fundo: base escura + brilhos "aurora" desfocados + grade com máscara + noise. */
function TechBg({ className = "" }: { className?: string }) {
    return (
        <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} style={{ background: "linear-gradient(160deg, #07061a 0%, #0d0824 55%, #140b2e 100%)" }}>
            <div className="absolute -left-24 -top-28 h-[28rem] w-[28rem] rounded-full opacity-70 blur-[110px] max-lg:h-80 max-lg:w-80 max-lg:blur-[90px]" style={{ background: "#7A3BFF" }} />
            <div className="absolute -bottom-32 -right-24 h-[22rem] w-[22rem] rounded-full opacity-40 blur-[110px] max-lg:h-72 max-lg:w-72 max-lg:blur-[90px]" style={{ background: "#FF7A00" }} />
            <div className="absolute left-1/3 top-1/2 h-60 w-60 rounded-full opacity-25 blur-[100px]" style={{ background: "#5420BF" }} />
            <div className="absolute inset-0" style={{ backgroundImage: GRID, backgroundSize: "44px 44px", maskImage: FADE, WebkitMaskImage: FADE }} />
            <div className="absolute inset-0 opacity-[0.07] mix-blend-overlay" style={{ backgroundImage: NOISE }} />
        </div>
    );
}

const Icon = ({ d }: { d: string }) => (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.07] text-[#C9B0FF]">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={d} />
        </svg>
    </span>
);

const BENEFITS = [
    { d: "M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z", t: "Candidaturas automáticas no LinkedIn, InfoJobs e sites de empresas", s: "Envio automático" },
    { d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z", t: "Currículo otimizado por IA para cada vaga", s: "Currículo com IA" },
    { d: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z", t: "Acompanhe tudo em um só painel", s: "Painel único" },
];

const chip = "flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur-md";

/** Chips ilustrativos (não são dados reais). Entrada em sequência + flutuar lento. */
function Chips() {
    return (
        <div className="relative mt-10 h-44 max-w-md select-none" aria-hidden>
            <div className="absolute left-0 top-0 animate-slide-up" style={i(6)}>
                <div className={`${chip} animate-float`} style={{ animationDuration: "6s" }}>
                    <svg viewBox="0 0 20 20" className="h-6 w-6 shrink-0"><circle cx="10" cy="10" r="10" fill="rgba(34,211,106,0.2)" /><path d="M6 10.5l2.8 2.8L14 8" fill="none" stroke="#22D36A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <div className="text-sm leading-tight">
                        <p className="font-semibold text-white">Candidatura enviada</p>
                        <p className="text-white/60">Desenvolvedor Front-end</p>
                    </div>
                </div>
            </div>
            <div className="absolute left-24 top-[3.75rem] animate-slide-up xl:left-32" style={i(7)}>
                <div className={`${chip} animate-float`} style={{ animationDuration: "7.5s", animationDelay: "-2s" }}>
                    <div className="text-sm leading-tight">
                        <p className="font-semibold text-white">Currículo 92% compatível</p>
                        <div className="mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full w-[92%] rounded-full" style={{ background: "linear-gradient(90deg, #7A3BFF, #FF7A00)" }} />
                        </div>
                    </div>
                </div>
            </div>
            <div className="absolute left-6 top-[7.5rem] animate-slide-up" style={i(8)}>
                <div className={`${chip} animate-float py-2.5`} style={{ animationDuration: "6.8s", animationDelay: "-4s" }}>
                    <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF7A00] opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#FF7A00]" /></span>
                    <p className="text-sm font-semibold text-white">12 vagas novas hoje</p>
                </div>
            </div>
        </div>
    );
}

const GRADIENT_TEXT = { backgroundImage: "linear-gradient(90deg, #B28CFF, #FF9A3D)" } as const;
const chipSm = "flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2 text-xs shadow-[0_10px_30px_-10px_rgba(0,0,0,0.7)] backdrop-blur-md";

/** Mobile: logo, título curto e 2 chips ilustrativos compactos acima do card. */
function MobileHero() {
    return (
        <div className="mb-4 flex flex-col items-center text-center text-white lg:hidden">
            <img src="/marca/apliquefy-horizontal-negativa.svg" alt="Apliquefy" className="h-10 w-auto drop-shadow-[0_0_22px_rgba(122,59,255,0.6)] animate-fade-in" />
            <p className="mt-2 animate-slide-up font-ap-display text-[1.35rem] font-bold leading-[1.2] tracking-tight" style={i(1)}>
                Pare de se candidatar.
                <br />
                Deixe o <span className="bg-clip-text text-transparent" style={GRADIENT_TEXT}>Apliquefy</span> fazer.
            </p>
            <div className="relative mt-4 h-[4.75rem] w-full select-none" aria-hidden>
                <div className="absolute left-0 top-0 animate-slide-up" style={i(3)}>
                    <div className={`${chipSm} animate-float`} style={{ animationDuration: "6s" }}>
                        <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0"><circle cx="10" cy="10" r="10" fill="rgba(34,211,106,0.2)" /><path d="M6 10.5l2.8 2.8L14 8" fill="none" stroke="#22D36A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        <span className="font-semibold">Candidatura enviada</span>
                    </div>
                </div>
                <div className="absolute right-0 top-[2.3rem] animate-slide-up" style={i(4)}>
                    <div className={`${chipSm} animate-float`} style={{ animationDuration: "7.5s", animationDelay: "-2s" }}>
                        <div className="text-left leading-tight">
                            <p className="font-semibold">Currículo 92% compatível</p>
                            <div className="mt-1.5 h-1 w-32 overflow-hidden rounded-full bg-white/10">
                                <div className="h-full w-[92%] rounded-full" style={{ background: "linear-gradient(90deg, #7A3BFF, #FF7A00)" }} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function AuthShell({ children }: { children: ReactNode }) {
    return (
        <div className="relative grid min-h-dvh overflow-hidden lg:grid-cols-[5fr_6fr]">
            {/* Mobile: a página inteira usa o fundo tech (o painel lateral só existe no desktop). */}
            <TechBg className="lg:hidden" />

            <aside className="relative hidden overflow-hidden text-white lg:flex">
                <TechBg />
                <div className="relative flex w-full flex-col justify-between p-12 xl:p-16">
                    <img src="/marca/apliquefy-horizontal-negativa.svg" alt="Apliquefy" className="h-14 w-auto self-start drop-shadow-[0_0_26px_rgba(122,59,255,0.55)] animate-fade-in xl:h-16" />

                    <div className="max-w-md py-10">
                        <p className="animate-slide-up font-ap-display text-3xl font-bold leading-[1.18] tracking-tight xl:text-[2.5rem]" style={i(1)}>
                            Pare de se candidatar. Deixe o{" "}
                            <span className="bg-clip-text text-transparent" style={GRADIENT_TEXT}>Apliquefy</span>{" "}
                            fazer isso por você.
                        </p>
                        <ul className="mt-8 space-y-4 text-[0.95rem] leading-snug text-white/80">
                            {BENEFITS.map((b, n) => (
                                <li key={b.t} className="flex items-center gap-3 animate-slide-up" style={i(n + 3)}>
                                    <Icon d={b.d} />
                                    <span>{b.t}</span>
                                </li>
                            ))}
                        </ul>
                        <Chips />
                    </div>

                    <p className="text-sm text-white/50">© {new Date().getFullYear()} Apliquefy</p>
                </div>
            </aside>

            {/* force-dark-mobile: tokens escuros <lg (theme.palette.js), para o card e os textos casarem com o fundo. */}
            <main className="force-dark-mobile relative flex flex-col items-center justify-start overflow-hidden px-4 py-4 text-fg lg:justify-center lg:bg-canvas lg:py-8">
                {/* Brilho sutil da marca para o fundo não ficar chapado (claro e escuro). */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 hidden lg:block"
                    style={{ background: "radial-gradient(45% 40% at 100% 0%, rgba(122,59,255,0.14), transparent 70%), radial-gradient(40% 35% at 0% 100%, rgba(255,122,0,0.08), transparent 70%)" }}
                />
                <div className="relative flex w-full max-w-[26rem] flex-col items-center">
                    <MobileHero />
                    <div className="flex w-full justify-center animate-slide-up max-lg:rounded-ap-card max-lg:shadow-[0_0_60px_-12px_rgba(122,59,255,0.6)]" style={i(2)}>
                        {children}
                    </div>
                    <ul className="mt-4 flex w-full justify-between gap-2 text-center text-[11px] leading-tight text-white/60 lg:hidden">
                        {BENEFITS.map((b) => (
                            <li key={b.s} className="flex flex-1 flex-col items-center gap-1.5">
                                <Icon d={b.d} />
                                {b.s}
                            </li>
                        ))}
                    </ul>
                </div>
            </main>
        </div>
    );
}
