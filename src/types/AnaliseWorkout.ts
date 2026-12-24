export type AnaliseStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

/**
 * Desfecho do bloco do atleta (fix-analysis-block-reason, D1/D3). `FORA_DA_JANELA` é derivado no
 * backend e chega sem `status` nem `id`. Ausente em análise anterior à change (N2).
 */
export type AtletaDesfecho = 'PUBLICADO' | 'BLOQUEADO' | 'VAZIO' | 'FALHA' | 'FORA_DA_JANELA';

export type PrimaryAnalysisCause =
    | 'ACCUMULATED_FATIGUE'
    | 'CNS_FATIGUE'
    | 'ENVIRONMENTAL_FACTORS'
    | 'NORMAL'
    | 'PACING_ERROR'
    | 'UNDERTRAINING';

export const PRIMARY_CAUSE_LABEL: Record<PrimaryAnalysisCause, string> = {
    ACCUMULATED_FATIGUE: 'Fadiga Acumulada',
    CNS_FATIGUE: 'Fadiga do SNC',
    ENVIRONMENTAL_FACTORS: 'Fatores Ambientais',
    NORMAL: 'Execução Normal',
    PACING_ERROR: 'Erro de Ritmo',
    UNDERTRAINING: 'Subtreino',
};

export interface AnaliseWorkout {
    /** Ausente no desfecho `FORA_DA_JANELA`. */
    id?: string;
    treinoRealizadoId: string;
    /** Ausente no desfecho `FORA_DA_JANELA`. */
    status?: AnaliseStatus;
    summary?: string;
    technicalInterpretation?: string;
    primaryCause?: PrimaryAnalysisCause;
    recommendation?: string;
    tags?: string[];
    executionScore?: number;
    rationale?: string;
    analyzedAt?: string;
    /** Bloco "o que o atleta leu" (analise-ia-treino-atleta) — ausente em análises antigas ou bloqueadas. */
    atletaReconhecimento?: string;
    atletaComoFoi?: string;
    atletaEsforco?: string;
    atletaProximoTreino?: string;
    atletaDesfecho?: AtletaDesfecho;
    /** Motivo interno do bloqueio (validador ou classificador) — vocabulário de treinador e suporte. */
    atletaBloqueadoMotivo?: string;
    /** `true` quando o classificador reteve a mensagem por sugerir mudança de plano (A13). */
    atletaMensagemRetida?: boolean;
}
