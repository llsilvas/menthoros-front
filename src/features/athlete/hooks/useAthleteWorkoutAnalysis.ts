import { useCallback, useEffect, useState } from 'react';
import { AthleteAnalysisService } from '../../../api/services/AthleteAnalysisService';
import type { AthleteWorkoutAnalysis } from '../../../types/AthleteWorkoutAnalysis';

export type UseAthleteWorkoutAnalysisStatus =
    | 'idle'      // sem treinoRealizadoId — nada a buscar
    | 'loading'   // primeira consulta em andamento
    | 'pending'   // 200 PENDING — análise processando
    | 'done'      // 200 COMPLETED
    | 'aguardando_relato' // 200 estado AGUARDANDO_RELATO — sem RPE; o "Como foi?" dispara a análise
    | 'sem_analise'       // 200 estado SEM_ANALISE — não haverá análise
    | 'empty'     // 204 — sem card (recurso desligado ou análise anterior ao estado)
    | 'error';

/** 15 s entre consultas em `pending`, por até 3 min (design D5) — a análise leva ~30–60 s. */
const INTERVALO_MS = 15_000;
const MAX_CONSULTAS = 12;

/**
 * Análise pós-treino do atleta para um realizado. Em `pending`, reconsulta a cada 15 s por até
 * 3 min enquanto o componente está montado; para ao concluir, esvaziar ou desmontar. Sem
 * WebSocket de propósito — passado o limite, o card permanece "Analisando…" e o atleta reabre
 * o treino mais tarde.
 */
export function useAthleteWorkoutAnalysis(treinoRealizadoId: string | null) {
    const [analysis, setAnalysis] = useState<AthleteWorkoutAnalysis | null>(null);
    const [status, setStatus] = useState<UseAthleteWorkoutAnalysisStatus>('idle');
    const [error, setError] = useState<Error | null>(null);
    // O id não muda depois do "Como foi?": recarregar força a nova leitura (fix-analysis-block-reason, 3.6).
    const [versao, setVersao] = useState(0);

    useEffect(() => {
        if (!treinoRealizadoId) {
            setAnalysis(null);
            setStatus('idle');
            setError(null);
            return;
        }

        let cancelado = false;
        let consultas = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const consultar = async (primeira: boolean) => {
            if (primeira) {
                // Sem isso, a leitura anterior (ex.: "aguardando relato") segue na tela durante o recarregar.
                setAnalysis(null);
                setStatus('loading');
                setError(null);
            }
            try {
                const dto = await AthleteAnalysisService.getByRealizado(treinoRealizadoId);
                if (cancelado) return;
                consultas += 1;
                if (!dto) {
                    setAnalysis(null);
                    setStatus('empty');
                    return;
                }
                setAnalysis(dto);
                if (dto.estado) {
                    setStatus(dto.estado === 'AGUARDANDO_RELATO' ? 'aguardando_relato' : 'sem_analise');
                    return;
                }
                if (dto.status === 'COMPLETED') {
                    setStatus('done');
                    return;
                }
                setStatus('pending');
                if (consultas < MAX_CONSULTAS) {
                    timer = setTimeout(() => consultar(false), INTERVALO_MS);
                }
            } catch (err) {
                if (cancelado) return;
                setError(err instanceof Error ? err : new Error('Erro ao buscar análise do treino'));
                setStatus('error');
            }
        };

        consultar(true);

        return () => {
            cancelado = true;
            if (timer) clearTimeout(timer);
        };
    }, [treinoRealizadoId, versao]);

    const recarregar = useCallback(() => setVersao((v) => v + 1), []);

    return { analysis, status, error, loading: status === 'loading', recarregar };
}
