import type { ExecucaoParcialInput, MotivoPulo, TreinoHoje } from '../../types/AthleteWorkoutToday';
import type { TreinoPlanejado } from '../../types/TreinoPlanejado';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';

/**
 * Modo treino do atleta autenticado (`/api/v1/atletas/me/treinos/hoje`). Restrito a ATLETA;
 * o atleta é resolvido no backend via JWT, não recebe id no path.
 */
export class AthleteWorkoutTodayService {
    /**
     * Treino planejado de hoje com alvos por etapa. `undefined` quando não há treino hoje (204).
     * @returns TreinoHoje treino de hoje
     * @throws ApiError
     */
    public static getTreinoHoje(): CancelablePromise<TreinoHoje | undefined> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/atletas/me/treinos/hoje',
        });
    }

    /**
     * "Não vou conseguir hoje" — marca o planejado de hoje como PERDIDO. Motivo opcional.
     * @returns TreinoHoje treino de hoje já com o pulo
     * @throws ApiError
     */
    public static pularHoje(motivo?: MotivoPulo): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/pular',
            body: motivo ? { motivo } : undefined,
            mediaType: 'application/json',
        });
    }

    /**
     * Declara o pulo de um treino da semana até o fim do domingo, no fuso do atleta. 422 com
     * `message` quando o estado ou a janela não aceitam.
     * @returns TreinoPlanejado o treino já com o pulo
     * @throws ApiError
     */
    public static pularTreino(treinoPlanejadoId: string, motivo?: MotivoPulo): CancelablePromise<TreinoPlanejado> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/{treinoPlanejadoId}/pular',
            path: { treinoPlanejadoId },
            body: motivo ? { motivo } : undefined,
            mediaType: 'application/json',
        });
    }

    /**
     * "Concluí o treino" — fecha o planejado de hoje como REALIZADO, com o realizado vinculado.
     * Idempotente quando já concluído; 422 com `message` quando o estado não aceita.
     * @returns TreinoHoje treino de hoje com `treinoRealizadoId`
     * @throws ApiError
     */
    public static concluirHoje(): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/concluir',
        });
    }

    /**
     * Declara o treino de hoje como PARCIAL (etapas concluídas ou minutos feitos). Não cria realizado.
     * @returns TreinoHoje treino de hoje com `fracaoExecucao`
     * @throws ApiError
     */
    public static declararParcialHoje(input: ExecucaoParcialInput): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/parcial',
            body: input,
            mediaType: 'application/json',
        });
    }

    /** Confirma a proposta de parcial. 409 se o treino ou a proposta mudou; 422 se não vale mais. */
    public static confirmPartialProposal(plannedWorkoutId: string, activityId: string, fraction: number): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/partial-proposal/confirm',
            body: { plannedWorkoutId, activityId, fraction },
            mediaType: 'application/json',
        });
    }

    /** Recusa a proposta: ela não volta para este planejado. */
    public static dismissPartialProposal(plannedWorkoutId: string): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/partial-proposal/dismiss',
            body: { plannedWorkoutId },
            mediaType: 'application/json',
        });
    }

    /** Registra a primeira exibição (métrica). */
    public static markPartialProposalShown(plannedWorkoutId: string): CancelablePromise<TreinoHoje> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/me/treinos/hoje/partial-proposal/shown',
            body: { plannedWorkoutId },
            mediaType: 'application/json',
        });
    }
}
