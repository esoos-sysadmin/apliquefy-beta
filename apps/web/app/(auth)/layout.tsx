import localFont from "next/font/local";

// Fonte da marca (03_Tipografia/Web), a mesma da /lp: títulos do painel e do card.
const display = localFont({
    src: [
        { path: "../lp/fonts/ApliquefyDisplayR2-Regular.woff2", weight: "400" },
        { path: "../lp/fonts/ApliquefyDisplay-Bold.woff2", weight: "700" },
    ],
    variable: "--font-ap-display",
    display: "swap",
});

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return <div className={display.variable}>{children}</div>;
}
