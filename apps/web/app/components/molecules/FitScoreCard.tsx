"use client";

// "Só vagas que combinam com você": nota mínima de aderência (fitMinScore) da campanha na nuvem.
export function FitScoreCard({ value, onChange }: { value: number; onChange: (value: number) => void }) {
    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">Só vagas que combinam com você</h3>
                <span className="rounded-full bg-sunken px-2 py-0.5 text-xs font-semibold text-muted">Opcional</span>
            </div>
            <p className="text-sm text-muted">
                A IA dá uma nota de 0 a 100 para cada vaga comparando com seu currículo. Abaixo da nota mínima, a vaga é pulada.
            </p>
            <label className="flex items-center gap-4">
                <span className="shrink-0 text-sm font-semibold">Nota mínima</span>
                <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                    className="h-11 min-w-0 flex-1 accent-[rgb(var(--c-accent))]"
                />
                <span className="w-10 text-right text-xl font-extrabold">{value}</span>
            </label>
            <span className="text-xs text-muted">0 desliga a avaliação.</span>
        </div>
    );
}
