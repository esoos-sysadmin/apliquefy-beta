export type FailureReason = { reason: string; count: number }

/**
 * errorLog é texto semi-livre do agente. Agrupa os padrões conhecidos em buckets;
 * mensagens desconhecidas viram o próprio texto (truncado) para que falhas recorrentes apareçam.
 */
export function classifyErrorLog(log: string | null): string {
    if (!log || !log.trim()) return "Sem detalhe"
    const l = log.toLowerCase()
    // Prefixos estáveis que o engine grava (fit_gate.FIT_MARKER e apply_agent.SKIP_MARKER).
    // Sem eles cada frase do LLM virava um bucket com contagem 1 e o painel não dizia nada.
    if (log.startsWith("FIT:")) return "Baixa aderência à vaga"
    if (log.startsWith("ELEGIBILIDADE:") || log.startsWith("PERGUNTA:")) return "Pergunta sem resposta no currículo"
    // Prefixos do worker da nuvem (SDD-candidatura-nuvem §7.4/§7.6).
    if (log.startsWith("BLOQUEIO:")) return "Site bloqueou o robô"
    if (log.startsWith("DESAFIO:") || log.startsWith("HANDOFF:")) return "Verificação não concluída"
    if (log.startsWith("TENTATIVAS:")) return "Tentativas esgotadas"
    if (log.startsWith("AGENTE:")) return "Agente não concluiu"
    if (l.includes("crash")) return "Erro no agente"
    if (l.includes("não concluiu") || l.includes("limite de passos") || l.includes("timeout")) return "Tempo/limite excedido"
    return log.length > 60 ? `${log.slice(0, 60)}…` : log
}


const TOP = 6

function top(map: Map<string, number>): FailureReason[] {
    return Array.from(map, ([reason, count]) => ({ reason, count }))
        .sort((x, y) => y.count - x.count)
        .slice(0, TOP)
}

/**
 * Agrupa (status, errorLog, count) em buckets de motivo. `failureReasons` soma failed + skipped
 * (formato antigo); `failureReasonsByStatus` separa os dois para a tela de relatórios.
 */
export function groupFailureReasons(rows: Array<{ status: string | null; errorLog: string | null; count: number }>) {
    const all = new Map<string, number>()
    const by = { skipped: new Map<string, number>(), failed: new Map<string, number>() }
    for (const r of rows) {
        if (r.status !== "skipped" && r.status !== "failed") continue
        const reason = classifyErrorLog(r.errorLog)
        all.set(reason, (all.get(reason) ?? 0) + r.count)
        by[r.status].set(reason, (by[r.status].get(reason) ?? 0) + r.count)
    }
    return {
        failureReasons: top(all),
        failureReasonsByStatus: { skipped: top(by.skipped), failed: top(by.failed) },
    }
}
