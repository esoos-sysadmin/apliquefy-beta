"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { clerkAppearance, useTheme } from "../../theme";
import { clerkLocalization } from "./localization";

// <lg: AuthShell pinta a tela de entrada inteira de escuro, então o card do Clerk também é escuro.
const MOBILE = "(max-width: 1023.98px)";
const subscribeMobile = (cb: () => void) => {
    const mq = window.matchMedia(MOBILE);
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
};
const useIsMobile = () => useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE).matches, () => false);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const onEntryScreen = pathname.startsWith("/login") || pathname.startsWith("/cadastro");
    const forceDark = useIsMobile() && onEntryScreen;
    const theme = useTheme();
    return (
        <ClerkProvider
            appearance={clerkAppearance[forceDark ? "dark" : theme]}
            localization={clerkLocalization}
            signInUrl="/login"
            signUpUrl="/cadastro"
            afterSignOutUrl="/login"
        >
            {children}
        </ClerkProvider>
    );
}
