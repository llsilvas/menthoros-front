import { useCallback, useState } from 'react';
import { InjuryClearanceService } from '../../../api/services/InjuryClearanceService';
import { conflictCode } from '../../../hooks/useAthleteInjury';
import type { InjuryConflictCode } from '../../../types/InjuryClearance';

export type InjuryAction = 'ciente' | 'manter' | 'liberar';

/** Ações do treinador sobre a lesão de um atleta: ciência, manter a restrição e liberar. */
export function useCoachInjuryActions(atletaId: string) {
  const [acting, setActing] = useState<InjuryAction | null>(null);
  const [errorCode, setErrorCode] = useState<InjuryConflictCode | 'GENERICO' | null>(null);

  const executar = useCallback(async (acao: InjuryAction, chamada: () => Promise<void>): Promise<boolean> => {
    setActing(acao);
    setErrorCode(null);
    try {
      await chamada();
      return true;
    } catch (e) {
      setErrorCode(conflictCode(e) ?? 'GENERICO');
      return false;
    } finally {
      setActing(null);
    }
  }, []);

  const darCiencia = useCallback(() => executar('ciente', () => InjuryClearanceService.darCiencia(atletaId)), [atletaId, executar]);
  // Observação vazia não vai no corpo (CA44): o serviço recebe `undefined`.
  const manterRestricao = useCallback((observacao?: string) => executar('manter', () => InjuryClearanceService.manterRestricao(atletaId, observacao?.trim() || undefined)), [atletaId, executar]);
  const liberar = useCallback((observacao?: string) => executar('liberar', () => InjuryClearanceService.liberar(atletaId, observacao?.trim() || undefined)), [atletaId, executar]);

  return { acting, errorCode, darCiencia, manterRestricao, liberar };
}
