import { ptBR } from "@clerk/localizations";

// Localização oficial do Clerk em pt-BR + textos da marca nas telas de entrada.
export const clerkLocalization = {
    ...ptBR,
    signIn: {
        ...ptBR.signIn,
        start: {
            ...ptBR.signIn?.start,
            title: "Entrar no Apliquefy",
            subtitle: "Bem-vindo de volta! Entre para continuar.",
        },
    },
    signUp: {
        ...ptBR.signUp,
        start: {
            ...ptBR.signUp?.start,
            title: "Criar sua conta",
            subtitle: "Comece a se candidatar no piloto automático.",
        },
    },
};
