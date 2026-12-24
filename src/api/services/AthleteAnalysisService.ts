import type { AthleteWorkoutAnalysis } from '../../types/AthleteWorkoutAnalysis';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';

export class AthleteAnalysisService {

    /**
     * Análise pós-treino do atleta autenticado para um treino realizado dele.
     * Sem análise pronta, o `200` traz `estado` (`AGUARDANDO_RELATO` | `SEM_ANALISE`) e nenhum `status`.
     * `null` (HTTP 204) só com o recurso desligado ou análise anterior ao estado (fix-analysis-block-reason,
     * D2.1). `404` quando o realizado não é do atleta.
     */
    public static async getByRealizado(
        treinoRealizadoId: string,
    ): Promise<AthleteWorkoutAnalysis | null> {
        const resposta = await __request<AthleteWorkoutAnalysis>(OpenAPI, {
            method: 'GET',
            url: '/api/v1/atletas/me/realizados/{id}/analise',
            path: {
                'id': treinoRealizadoId,
            },
            errors: {
                404: 'Treino realizado não encontrado ou de outro atleta',
            },
        });
        return resposta ?? null;
    }
}
