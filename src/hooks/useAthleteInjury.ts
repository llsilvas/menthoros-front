import { useCallback, useState } from 'react';
import { InjuryClearanceService } from '../api/services/InjuryClearanceService';
import type { ClearanceSignal, InjuryConflictCode } from '../types/InjuryClearance';

/** Código do `409` do backend (`ApiError.body.code`), ou `null` quando o erro não é um conflito conhecido. */
export function conflictCode(e: unknown): InjuryConflictCode | null {
    const status = (e as { status?: number } | null)?.status;
    const code = (e as { body?: { code?: string } } | null)?.body?.code;
    return status === 409 && code ? (code as InjuryConflictCode) : null;
}

/** Ações do atleta sobre a própria lesão: reportar e pedir liberação (`add-injury-clearance-flow`). */
export function useAthleteInjury() {
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const executar = useCallback(async (acao: () => Promise<unknown>): Promise<boolean> => {
        setEnviando(true);
        setError(null);
        try {
            await acao();
            return true;
        } catch (e) {
            setError(e instanceof Error ? e : new Error('Não foi possível enviar'));
            return false;
        } finally {
            setEnviando(false);
        }
    }, []);

    const reportar = useCallback((descricao?: string) => executar(() => InjuryClearanceService.reportar(descricao)), [executar]);
    const pedirLiberacao = useCallback((tipo: ClearanceSignal) => executar(() => InjuryClearanceService.pedirLiberacao(tipo)), [executar]);

    return { enviando, error, reportar, pedirLiberacao };
}
