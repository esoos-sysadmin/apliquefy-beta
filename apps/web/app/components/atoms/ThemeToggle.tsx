"use client";

import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "../../lib/theme";

export function ThemeToggle() {
    const theme = useTheme();
    const next = theme === "dark" ? "light" : "dark";

    return (
        <button
            type="button"
            onClick={() => setTheme(next)}
            className="nav-item flex min-h-[44px] w-full lg:min-h-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-muted"
            aria-label={`Ativar tema ${next === "dark" ? "escuro" : "claro"}`}
        >
            {theme === "dark" ? <Sun key="sun" size={16} className="animate-scale-in" /> : <Moon key="moon" size={16} className="animate-scale-in" />}
            {theme === "dark" ? "Tema claro" : "Tema escuro"}
        </button>
    );
}
