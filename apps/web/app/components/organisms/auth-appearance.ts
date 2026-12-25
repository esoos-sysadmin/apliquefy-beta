// Ajustes do card do Clerk (cores/raio/fonte vêm de clerkAppearance no provider).
// `!` vence os estilos do Clerk, que entram depois do Tailwind.
export const authAppearance = {
    elements: {
        rootBox: "!w-full",
        cardBox: "!w-full !max-w-full !rounded-ap-card !border !border-line !shadow-[0_8px_30px_-12px_rgb(20_18_28/0.25)]",
        card: "!rounded-ap-card !shadow-none",
        headerTitle: "font-ap-display !font-bold !text-2xl",
        formButtonPrimary: "!shadow-none !normal-case !font-semibold !bg-accent hover:!bg-accent-hover !text-white",
        socialButtonsBlockButton: "!border !border-solid !border-line-strong !bg-surface !shadow-none hover:!bg-raised",
        formFieldInput: "!border-line-strong focus:!border-accent",
        footerActionLink: "!text-accent-text hover:!text-accent-hover",
    },
} as const;
