import { format, isSameDay, parseISO } from 'date-fns';
import type { PlanoSemanal } from '../../../types/PlanoSemanal';
import type { TreinoPlanejado } from '../../../types/TreinoPlanejado';
import { workoutTypeColor } from '../../../theme/activeTheme';
import { tipoTreinoLabel } from './homeAdapter';
import { parseDuracaoMin } from './parseDuracaoMin';
import { statusDoDia, statusValue, treinoConcluido, type DayStatus } from './dayStatus';

export type AgendaDayStatus = DayStatus;

export interface AgendaWorkout {
  title: string;
  description: string;
  /** Cor do tipo pelo enum do backend (`workoutTypeColor`) — a mesma da Home. */
  color: string;
  durationMin?: number;
  /** Prescrita (`distanciaKm`) ou derivada de duração × `ritmoAlvo`; ausente quando não há base. */
  distanceKm?: number;
  distanceEstimated: boolean;
  zoneLabel?: string;
  temEtapas: boolean;
  treinoRealizadoId?: string;
  /** Análise pós-treino pronta para o atleta (flag do contrato do plano). */
  analiseDisponivel: boolean;
  /** ID da prova vinculada, quando `tipoTreino = PROVA` (prova-no-plano-semanal). */
  provaId?: string;
  /** Ritmo alvo bruto do treino (ex: "4:59 min/km"); a linha de meta da PROVA usa `duracaoMinRaw`. */
  ritmoAlvo?: string;
  /** Duração como o backend enviou ("HH:MM:SS"/"MM:SS"), para a meta "N km · Prova · meta hh:mm:ss". */
  duracaoMinRaw?: string;
  treino: TreinoPlanejado;
}

export interface AgendaDay {
  date: Date;
  iso: string;
  /** Hoje é um eixo próprio: um treino feito hoje é `concluido` E `isToday`. */
  isToday: boolean;
  status: AgendaDayStatus;
  workout: AgendaWorkout | null;
  /**
   * Dia que a IA prescreveu como descanso (show-descanso-no-plano, CA4). Diferente de "dia sem
   * treino": antes desta feature os dois eram indistinguíveis na tela. O **motivo** do backend não
   * entra aqui de propósito — é texto escrito para o treinador.
   */
  descansoPrescrito: boolean;
  /**
   * Treino que o coach está ajustando num plano reaberto (add-reopened-plan-workout-freeze, D5):
   * o backend omite o treino e manda a data em `diasEmRevisao`. Tem precedência sobre o descanso.
   */
  emRevisao: boolean;
  /**
   * Dia passado da semana ainda aberta para o atleta (`data < hoje <= semanaFim`), com treino que
   * aceita a declaração de pulo: PENDENTE ou PERDIDO sem registro (A6).
   */
  podeDeclararPulo?: boolean;
}

export interface WeekAgenda {
  dias: AgendaDay[];
  contemHoje: boolean;
  /** 1..7 quando o plano contém hoje; `null` quando é outra semana. */
  diaDaSemana: number | null;
  treinosPlanejados: number;
  treinosFeitos: number;
}

import { indiceDoDia, weekDatesFromInicio } from '../../../utils/semana';

const toIso = (d: Date) => format(d, 'yyyy-MM-dd');

// Reexportado de `utils/semana` para não quebrar quem já importava daqui (task 1.3).
export { weekDatesFromInicio } from '../../../utils/semana';


/** Aceita número, "HH:MM:SS"/"MM:SS" (serialização do backend) e "50 min" (texto livre do coach). */
function duracaoMinutos(duracao?: string | number): number | undefined {
  if (typeof duracao === 'number') return Math.round(duracao);
  const serializada = parseDuracaoMin(duracao);
  if (serializada !== null) return serializada;
  const livre = duracao?.match(/^\s*(\d+)/);
  return livre ? Number(livre[1]) : undefined;
}

/** "5:00 min/km" → 5.0; "4:45" → 4.75; qualquer outra forma → `undefined`. */
function paceMinPorKm(ritmoAlvo?: string): number | undefined {
  const m = ritmoAlvo?.match(/(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  const min = Number(m[1]) + Number(m[2]) / 60;
  return min > 0 ? min : undefined;
}

function distancia(treino: TreinoPlanejado, durationMin?: number): { km?: number; estimada: boolean } {
  if (treino.distanciaKm && treino.distanciaKm > 0) return { km: treino.distanciaKm, estimada: false };
  const pace = paceMinPorKm(treino.ritmoAlvo);
  if (durationMin && pace) return { km: Math.round((durationMin / pace) * 10) / 10, estimada: true };
  return { estimada: false };
}

/**
 * Agenda vertical do Plano (design D1/D2): sete dias da semana do plano, status por dia, cor por
 * `workoutTypeColor` (enum do backend — nunca o `WorkoutType` local do antigo DayCard), distância
 * prescrita antes de derivada, e `temEtapas` por treino para o toque decidir entre expandir e abrir
 * o detalhe. "Hoje" é `plano.hoje` (fuso do atleta, E6); a data do aparelho só sem o campo.
 */
export function buildWeekAgenda(plano: PlanoSemanal, aparelho: Date = new Date()): WeekAgenda {
  const hoje = plano.hoje ? parseISO(plano.hoje) : aparelho;
  const semanaAberta = toIso(hoje) <= plano.semanaFim;
  const dates = weekDatesFromInicio(plano.semanaInicio);
  const treinos = plano.treinosPlanejados ?? [];

  // Dias prescritos como descanso, por índice na semana (0 = segunda).
  const indicesDeDescanso = new Set(
    (plano.restDays ?? []).map((d) => indiceDoDia(d.dayOfWeek)).filter((i) => i >= 0),
  );

  const datasEmRevisao = new Set(plano.diasEmRevisao ?? []);

  const dias: AgendaDay[] = dates.map((date, indiceNaSemana) => {
    const iso = toIso(date);
    const emRevisao = datasEmRevisao.has(iso);
    const descansoPrescrito = !emRevisao && indicesDeDescanso.has(indiceNaSemana);
    const treino = treinos.find((t) => t.dataTreino === iso);
    const isToday = isSameDay(date, hoje);
    const status = statusDoDia(treino, date, hoje);
    if (!treino) return { date, iso, isToday, status, workout: null, descansoPrescrito, emRevisao, podeDeclararPulo: false };
    const estado = statusValue(treino.statusTreino);
    const podeDeclararPulo = Boolean(treino.id) && semanaAberta && iso < toIso(hoje)
      && (estado === 'PENDENTE' || (estado === 'PERDIDO' && !treino.puladoEm));
    const durationMin = duracaoMinutos(treino.duracaoMin);
    const { km, estimada } = distancia(treino, durationMin);
    return {
      date, iso, isToday, status, descansoPrescrito, emRevisao, podeDeclararPulo,
      workout: {
        title: tipoTreinoLabel(treino.tipoTreino),
        description: treino.descricao ?? '',
        color: workoutTypeColor(treino.tipoTreino),
        durationMin,
        distanceKm: km,
        distanceEstimated: estimada,
        zoneLabel: treino.zonaAlvo || undefined,
        temEtapas: (treino.etapas?.length ?? 0) > 0,
        treinoRealizadoId: treino.treinoRealizadoId,
        analiseDisponivel: treino.analiseAtletaDisponivel === true,
        provaId: treino.provaId,
        ritmoAlvo: treino.ritmoAlvo,
        duracaoMinRaw: typeof treino.duracaoMin === 'string' ? treino.duracaoMin : undefined,
        treino,
      },
    };
  });

  const indiceHoje = dias.findIndex((d) => d.isToday);
  const planejados = dias.filter((d) => d.workout !== null);
  const feitos = planejados.filter((d) => treinoConcluido(d.workout!.treino));

  return {
    dias,
    contemHoje: indiceHoje >= 0,
    diaDaSemana: indiceHoje >= 0 ? indiceHoje + 1 : null,
    treinosPlanejados: planejados.length,
    treinosFeitos: feitos.length,
  };
}
