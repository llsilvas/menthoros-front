import { useCallback, useState } from 'react';
import { ApiError } from '../../../api/core/ApiError';
import { AthleteWorkoutTodayService } from '../../../api/services/AthleteWorkoutTodayService';
import type { MotivoPulo } from '../../../types/AthleteWorkoutToday';

const ERRO_GENERICO = 'Não foi possível salvar. Tente novamente.';

/**
 * Declaração de pulo de um treino passado da semana (`POST /me/treinos/{id}/pular`). O 422 traz
 * `message` escrita para o atleta (semana fechada, treino já feito) e vai para a tela.
 */
export function useDeclareWorkoutSkip() {
    const [declarando, setDeclarando] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const declarar = useCallback(async (treinoPlanejadoId: string, motivo?: MotivoPulo) => {
        try {
            setDeclarando(true);
            setError(null);
            await AthleteWorkoutTodayService.pularTreino(treinoPlanejadoId, motivo);
        } catch (err) {
            const erro = err instanceof ApiError && err.status === 422 && typeof err.body?.message === 'string'
                ? new Error(err.body.message) : new Error(ERRO_GENERICO);
            setError(erro);
            throw erro;
        } finally {
            setDeclarando(false);
        }
    }, []);

    const limparErro = useCallback(() => setError(null), []);

    return { declarar, declarando, error, limparErro };
}
