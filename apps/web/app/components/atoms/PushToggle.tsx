"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useAuthenticatedClient } from "../../lib/auth/client/clerk";

const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
    const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

// Liga/desliga o aviso de "precisa de você" (§6.5). No iOS só existe com o app instalado na tela
// inicial; sem suporte ou sem chave VAPID o botão nem aparece (o aviso cai no e-mail).
// Desligar cancela a inscrição só no navegador: o servidor apaga a linha sozinha quando o serviço
// de push responde 404/410 (needs-user.service.ts), e sem entrega o aviso cai no e-mail.
export function PushToggle() {
    const { getClient } = useAuthenticatedClient();
    const [state, setState] = useState<"unsupported" | "off" | "on" | "denied">("unsupported");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!VAPID_KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
        if (Notification.permission === "denied") return setState("denied");
        navigator.serviceWorker
            .register("/sw.js")
            .then((reg) => reg.pushManager.getSubscription())
            .then((sub) => setState(sub ? "on" : "off"))
            .catch(() => setState("unsupported"));
    }, []);

    async function enable() {
        if (!VAPID_KEY) return;
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_KEY) });
        await (await getClient()).post("/push/subscribe", sub.toJSON());
        setState("on");
    }

    async function disable() {
        const reg = await navigator.serviceWorker.register("/sw.js");
        await (await reg.pushManager.getSubscription())?.unsubscribe();
        setState("off");
    }

    async function toggle() {
        setBusy(true);
        try {
            await (state === "on" ? disable() : enable());
        } catch {
            // Permissão negada no prompt vira "bloqueado"; qualquer outra falha mantém o estado anterior.
            if (Notification.permission === "denied") setState("denied");
        } finally {
            setBusy(false);
        }
    }

    if (state === "unsupported") return null;
    const on = state === "on";
    const denied = state === "denied";
    const text = denied ? "Avisos bloqueados no navegador" : on ? "Avisos ligados" : "Avisos desligados";
    return (
        <button
            type="button"
            onClick={toggle}
            disabled={denied || busy}
            aria-pressed={on}
            aria-busy={busy || undefined}
            title={denied ? text : undefined}
            className="nav-item flex min-h-[44px] w-full lg:min-h-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-muted disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:!bg-transparent disabled:hover:!text-muted"
        >
            {on ? <Bell key="on" size={16} className="animate-scale-in" /> : <BellOff key="off" size={16} className="animate-scale-in" />}
            {text}
        </button>
    );
}
