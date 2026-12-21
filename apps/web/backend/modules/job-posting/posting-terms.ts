// Casamento de título por termos de busca, igual nos dois lados do catálogo de vagas:
// o filtro do banco nas candidatas (ILIKE) e o filtro do que a descoberta grava.

const STOP = new Set("a o as os de da do das dos e em para com of the and for in at to".split(" "))

/** "engenheiro de dados, data engineer" → [["engenheiro","dados"], ["data","engineer"]] */
export function termGroups(terms?: string | null): string[][] {
    return (terms ?? "")
        .split(/[,;|]/)
        .map((t) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w)))
        .filter((words) => words.length)
}

/** Algum grupo com todas as palavras contidas no título (mesma regra do ILIKE '%palavra%'). */
export function titleMatches(title: string, groups: string[][]): boolean {
    const t = title.toLowerCase()
    return groups.some((words) => words.every((w) => t.includes(w)))
}
