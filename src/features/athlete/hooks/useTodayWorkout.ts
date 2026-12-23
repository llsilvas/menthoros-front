import { useCallback, useState } from 'react';
import { ApiError } from '../../../api/core/ApiError';
import { AthleteWorkoutTodayService } from '../../../api/services/AthleteWorkoutTodayService';
import type { ExecucaoParcialInput, MotivoPulo, TreinoHoje } from '../../../types/AthleteWorkoutToday';

// O 422 traz a regra recusada em `message`, escrita para o atleta ("Treino marcado como não feito").
function erroDaApi(err: unknown, fallback: string): Error {
    if (err instanceof ApiError && typeof err.body?.message === 'string') return new Error(err.body.message);
    return err instanceof Error ? err : new Error(fallback);
}

/** Modo treino: o planejado de hoje (`GET /me/treinos/hoje`) e as ações de pular, concluir e parcial. */
export function useTodayWorkout() {
    const [treino, setTreino] = useState<TreinoHoje | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [pulando, setPulando] = useState(false);
    const [pularError, setPularError] = useState<Error | null>(null);
    const [concluindo, setConcluindo] = useState(false);
    const [concluirError, setConcluirError] = useState<Error | null>(null);
    const [declarandoParcial, setDeclarandoParcial] = useState(false);
    const [parcialError, setParcialError] = useState<Error | null>(null);

    const fetchTreino = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            // Sem treino hoje é 204 → undefined; estado vazio, não erro.
            setTreino((await AthleteWorkoutTodayService.getTreinoHoje()) ?? null);
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Erro ao buscar o treino de hoje'));
        } finally {
            setLoading(false);
        }
    }, []);

    const pular = useCallback(async (motivo?: MotivoPulo) => {
        try {
            setPulando(true);
            setPularError(null);
            const atualizado = await AthleteWorkoutTodayService.pularHoje(motivo);
            setTreino(atualizado);
            return atualizado;
        } catch (err) {
            const erro = err instanceof Error ? err : new Error('Erro ao pular o treino de hoje');
            setPularError(erro);
            throw erro;
        } finally {
            setPulando(false);
        }
    }, []);

    const concluir = useCallback(async () => {
        try {
            setConcluindo(true);
            setConcluirError(null);
            const atualizado = await AthleteWorkoutTodayService.concluirHoje();
            setTreino(atualizado);
            return atualizado;
        } catch (err) {
            const erro = erroDaApi(err, 'Erro ao concluir o treino de hoje');
            setConcluirError(erro);
            throw erro;
        } finally {
            setConcluindo(false);
        }
    }, []);

    const declararParcial = useCallback(async (input: ExecucaoParcialInput) => {
        try {
            setDeclarandoParcial(true);
            setParcialError(null);
            const atualizado = await AthleteWorkoutTodayService.declararParcialHoje(input);
            setTreino(atualizado);
            return atualizado;
        } catch (err) {
            const erro = erroDaApi(err, 'Erro ao registrar o parcial');
            setParcialError(erro);
            throw erro;
        } finally {
            setDeclarandoParcial(false);
        }
    }, []);

    return {
        treino, loading, error, fetchTreino,
        pular, pulando, pularError,
        concluir, concluindo, concluirError,
        declararParcial, declarandoParcial, parcialError,
    };
}
