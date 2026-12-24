/**
 * Análise pós-treino na visão do ATLETA — contrato de
 * `GET /api/v1/atletas/me/realizados/{id}/analise` (analise-ia-treino-atleta, D4).
 *
 * `PENDING` vale por elegibilidade: o backend devolve 200 PENDING mesmo antes de a linha de
 * análise existir (janela do processamento assíncrono logo após o registro). O contrato nunca
 * traz os campos técnicos do coach (interpretação, causa, score, tags).
 */
export type AthleteAnalysisStatus = 'PENDING' | 'COMPLETED';

/**
 * Presente só quando não há análise para mostrar (fix-analysis-block-reason, D2.1); aí `status`
 * vem ausente. "Em análise" continua sendo `status = PENDING`.
 */
export type AthleteAnalysisEstado = 'AGUARDANDO_RELATO' | 'SEM_ANALISE';

/**
 * Veredito determinístico de aderência ao plano (sem LLM), calculado no backend
 * (add-athlete-workout-verdict-chip, D2). O front só pinta — nunca rederiva limiar.
 */
export type WorkoutPlanVerdict =
    | 'DENTRO_DO_PLANO'
    | 'ABAIXO_DO_PLANO'
    | 'ACIMA_DO_PLANO'
    | 'ESFORCO_ACIMA_DO_ESPERADO';

export interface AthleteAnalysisExecutado {
    duracaoMin?: number;
    distanciaKm?: number;
    rpe?: number;
    /** FonteDados em OBJECT (`{ value, label }`); base da atribuição do Garmin. */
    fonteDados?: { value: string; label: string } | string | null;
    /** Modelo do dispositivo; ausente quando desconhecido. */
    deviceName?: string | null;
}

export interface AthleteAnalysisPlanejado {
    duracaoMin?: number;
    distanciaKm?: number;
    rpeEsperado?: number;
}

export interface AthleteWorkoutAnalysis {
    /** Ausente quando há `estado`. */
    status?: AthleteAnalysisStatus;
    estado?: AthleteAnalysisEstado;
    analyzedAt?: string;
    reconhecimento?: string;
    comoFoi?: string;
    esforco?: string;
    proximoTreino?: string;
    executado: AthleteAnalysisExecutado;
    /** Ausente quando o realizado não tem treino planejado vinculado. */
    planejado?: AthleteAnalysisPlanejado;
    /** Ausente sem planejado vinculado ou sem dimensão comparável. */
    veredito?: WorkoutPlanVerdict;
    /** `true` quando o treino planejado está em revisão do treinador: sem comparação nem veredito até a aprovação. */
    prescricaoEmRevisao?: boolean;
}
