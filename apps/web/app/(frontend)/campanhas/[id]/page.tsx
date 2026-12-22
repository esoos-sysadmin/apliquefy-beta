// Detalhes/edição agora são um painel lateral sobre a lista; links antigos redirecionam.
import { redirect } from "next/navigation";

export default async function CampaignRedirect({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ aba?: string }>;
}) {
    const [{ id }, { aba }] = await Promise.all([params, searchParams]);
    redirect(`/campanhas?campanha=${encodeURIComponent(id)}${aba === "editar" ? "&modo=editar" : ""}`);
}
