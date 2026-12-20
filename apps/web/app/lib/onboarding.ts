// Primeiro acesso: os 3 passos saem dos dados que o usuário já tem, não de uma flag.
// Assim o guia some sozinho quando o último passo é feito e volta se a pessoa apagar
// tudo, sem coluna nova no banco nem flag que dessincroniza.
// ponytail: sem "pular tutorial"; se pedirem, uma data em Clerk publicMetadata resolve.

export type OnboardingStepId = "resume" | "campaign" | "activate";
export type OnboardingStepState = "done" | "current" | "locked";

export interface OnboardingStep {
    id: OnboardingStepId;
    state: OnboardingStepState;
}

export interface OnboardingProgress {
    steps: OnboardingStep[];
    doneCount: number;
    complete: boolean;
}

export function onboardingProgress(
    resumes: readonly unknown[],
    campaigns: readonly { status: string }[],
): OnboardingProgress {
    const done: Record<OnboardingStepId, boolean> = {
        resume: resumes.length > 0,
        campaign: campaigns.length > 0,
        activate: campaigns.some((c) => c.status === "active"),
    };
    const order: OnboardingStepId[] = ["resume", "campaign", "activate"];
    // o atual é o primeiro não feito; os depois dele ficam travados
    const current = order.find((id) => !done[id]);
    const steps = order.map((id) => ({
        id,
        state: (done[id] ? "done" : id === current ? "current" : "locked") as OnboardingStepState,
    }));
    const doneCount = order.filter((id) => done[id]).length;
    return { steps, doneCount, complete: doneCount === order.length };
}
