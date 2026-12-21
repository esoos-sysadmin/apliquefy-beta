// Config de campanha "Sites de empresas" compartilhada pelo assistente (campanhas/nova) e pela
// edição (campanhas/[id]/editar): conversão formulário ↔ API e as regras do atsConfigSchema.

import type { AtsFormValues } from "../components/organisms/AtsParametersForm";
import type { CampaignAtsConfig } from "../types/campaign";
import type { CreateAtsCampaignInput } from "./types/campaign-types";
import type { FieldError } from "./format-field-errors";

const split = (value?: string | null) => (value ?? "").split(",").map((t) => t.trim()).filter(Boolean);

export function atsConfigToValues(config?: CampaignAtsConfig | null): AtsFormValues {
    return {
        searchTerms: split(config?.searchTerms),
        location: split(config?.locationTerm),
        workModels: config?.workModels ?? [],
        seniorities: config?.seniorities ?? [],
        excludeTerms: config?.excludeTerms ?? [],
        atsAllowlist: (config?.atsAllowlist ?? []) as AtsFormValues["atsAllowlist"],
        fitMinScore: String(config?.fitMinScore ?? 0),
        consent: true, // já aceito na criação; só o assistente pergunta
    };
}

export function atsConfigPayload(values: AtsFormValues): CreateAtsCampaignInput["atsConfig"] {
    return {
        searchTerms: values.searchTerms.join(", "),
        locationTerm: values.location.join(", ") || undefined,
        workModels: values.workModels,
        seniorities: values.seniorities,
        excludeTerms: values.excludeTerms,
        atsAllowlist: values.atsAllowlist,
        fitMinScore: Number(values.fitMinScore || 0),
    };
}

// Espelha os schemas do backend (validations/campaign.ts) para não estourar 400 só ao salvar.
// `ats` liga as regras extras da nuvem (teto de 200 caracteres, termos excluídos).
export function searchErrors(terms: string[], location: string[], ats?: { excludeTerms: string[] }): FieldError[] {
    const errors: FieldError[] = [];
    const termsText = terms.join(", ");
    const locationText = location.join(", ");
    const termsLabel = "Cargos ou palavras-chave";
    if (terms.length === 0) errors.push({ path: "searchTerms", label: termsLabel, message: "Adicione ao menos um cargo (digite e aperte Enter)" });
    else if (termsText.trim().length < 2) errors.push({ path: "searchTerms", label: termsLabel, message: "Use ao menos 2 caracteres" });
    else if (ats && termsText.length > 200) errors.push({ path: "searchTerms", label: termsLabel, message: "Use no máximo 200 caracteres no total" });
    if (locationText && locationText.trim().length < 2) errors.push({ path: "location", label: "Localização", message: "Use ao menos 2 caracteres" });
    if (ats && locationText.length > 200) errors.push({ path: "location", label: "Localização", message: "Use no máximo 200 caracteres no total" });
    if (ats && (ats.excludeTerms.length > 20 || ats.excludeTerms.some((t) => t.length > 60)))
        errors.push({ path: "excludeTerms", label: "Termos excluídos", message: "No máximo 20 termos de até 60 caracteres" });
    return errors;
}
