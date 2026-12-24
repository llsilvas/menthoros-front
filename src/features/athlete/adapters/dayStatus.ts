import type { TreinoPlanejado } from '../../../types/TreinoPlanejado';
import { getSafeValue } from '../../../utils/safeValues';
import { MOTIVO_PULO_LABELS, type MotivoPulo } from '../../../types/AthleteWorkoutToday';

/** Status operacional de um dia do plano — independente de ser hoje (isso é outro eixo). */
export type DayStatus = 'concluido' | 'pulado' | 'sem_registro' | 'futuro' | 'pendente' | 'descanso';

export function statusValue(status: TreinoPlanejado['statusTreino']): string {
  return (getSafeValue(status) ?? '').toString().toUpperCase();
}

export function treinoConcluido(treino: TreinoPlanejado): boolean {
  const s = statusValue(treino.statusTreino);
  return s === 'REALIZADO' || s === 'PARCIAL';
}

/**
 * Fonte única para Home ("Sua semana") e Plano (agenda). "Hoje" NÃO é um status: um treino feito
 * hoje é `concluido` e hoje ao mesmo tempo — misturar os dois eixos escondia o check justamente no
 * dia mais importante.
 */
export function statusDoDia(treino: TreinoPlanejado | undefined, date: Date, hoje: Date): DayStatus {
  if (!treino) return 'descanso';
  if (treinoConcluido(treino)) return 'concluido';
  const s = statusValue(treino.statusTreino);
  // O marcador da declaração é o carimbo, nunca o motivo (R6): PERDIDO sem ele é "sem registro".
  if (s === 'PERDIDO') return treino.puladoEm ? 'pulado' : 'sem_registro';
  if (s === 'CANCELADO') return 'pulado';
  return date > hoje ? 'futuro' : 'pendente';
}

/** "pulado · dor", "pulado" ou "sem registro" para um PERDIDO (Q8, E4); `null` nos demais status. */
export function rotuloDoStatus(treino: TreinoPlanejado): string | null {
  if (statusValue(treino.statusTreino) !== 'PERDIDO') return null;
  if (!treino.puladoEm) return 'sem registro';
  const motivo = treino.motivoPulo && treino.motivoPulo in MOTIVO_PULO_LABELS
    ? MOTIVO_PULO_LABELS[treino.motivoPulo as MotivoPulo] : null;
  return motivo ? `pulado · ${motivo}` : 'pulado';
}
