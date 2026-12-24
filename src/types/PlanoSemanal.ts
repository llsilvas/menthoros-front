import type { TreinoPlanejado, CreateTreinoPlanejado } from './TreinoPlanejado';
import type { ConexaoCanalDto } from './AtletaPerfilCoach';
import { surface, semantic } from '../theme/tokens';

// Enums e tipos base — espelha PlanoStatus.java no backend
export type PlanoStatus = 'PLANEJADO' | 'INICIADO' | 'EM_ANDAMENTO' | 'ATIVO' | 'CONCLUIDO';

export type MetodoGeracaoPlano = 'PROXIMA_SEMANA' | 'SEMANA_ATUAL';

// Interface principal do Plano Semanal
export interface PlanoSemanal {
  id?: string;
  atletaId: string;
  planoTreinoId?: string;
  semanaInicio: string;
  semanaFim: string;
  volumePlanejadoKm: number;
  volumeRealizadoKm: number;
  volumeAlvoKm: number;
  tsbInicio?: number;
  tsbFim?: number;
  status: PlanoStatus;
  observacoes?: string;
  objetivoSemanal?: string;
  treinosPlanejados?: TreinoPlanejado[];
  /**
   * Dias prescritos como descanso (add-descanso-explicito-por-fadiga). Ausente, `null` ou `[]` em
   * plano anterior à feature.
   */
  restDays?: RestDayDto[] | null;
  /**
   * Canal de relógio do atleta, mesma resolução do perfil (revogada vem com `ativo: false`); ausente
   * quando o atleta nunca conectou. Só na listagem do coach (editar-treino-aprovado-planos-dialog).
   */
  conexaoCanal?: ConexaoCanalDto | null;
  /**
   * Plano reaberto pelo treinador (add-reopened-plan-workout-freeze, D5). Só vem preenchido para o
   * atleta; o treinador recebe sempre `false`.
   */
  emRevisao?: boolean;
  /**
   * Datas (`yyyy-MM-dd`) cujo treino o treinador está revisando: o treino foi omitido de
   * `treinosPlanejados` e o dia mostra o selo no lugar do conteúdo.
   */
  diasEmRevisao?: string[] | null;
  /** "Hoje" do atleta no fuso dele (`yyyy-MM-dd`); só na visão do atleta (E6). */
  hoje?: string | null;
}

/** Espelha `RestDayOutputDto` do backend. */
export interface RestDayDto {
  dayOfWeek: string;
  reason: string;
}

// Interface para criacao de Plano Semanal
export interface CreatePlanoSemanal {
  atletaId: string;
  planoTreinoId?: string;
  semanaInicio: string;
  semanaFim: string;
  volumePlanejadoKm: number;
  volumeRealizadoKm: number;
  volumeAlvoKm: number;
  tsbInicio?: number;
  tsbFim?: number;
  status: PlanoStatus;
  observacoes?: string;
  objetivoSemanal?: string;
  treinosPlanejados?: CreateTreinoPlanejado[];
}

// Interface para atualizacao de Plano Semanal
export interface UpdatePlanoSemanal extends Partial<CreatePlanoSemanal> {
  id: string;
}

// Interface para filtros de Plano Semanal
export interface PlanoSemanalFilters {
  atletaId?: string;
  status?: PlanoStatus;
  semanaInicio?: string;
  semanaFim?: string;
  volumeMinKm?: number;
  volumeMaxKm?: number;
}

export const calcularProgressoVolume = (realizado: number, planejado: number): number => {
  if (planejado === 0) return 0;
  return Math.round((realizado / planejado) * 100);
};

export const obterStatusColor = (status: PlanoStatus): string => {
  const statusColors: Record<PlanoStatus, string> = {
    PLANEJADO: surface[500],
    INICIADO: semantic.info[500],
    EM_ANDAMENTO: semantic.warning[500],
    ATIVO: semantic.info[500],
    CONCLUIDO: semantic.success[500],
  };

  return statusColors[status] ?? surface[500];
};

export const obterStatusLabel = (status: PlanoStatus): string => {
  const statusLabels: Record<PlanoStatus, string> = {
    PLANEJADO: 'Planejado',
    INICIADO: 'Iniciado',
    EM_ANDAMENTO: 'Em andamento',
    ATIVO: 'Ativo',
    CONCLUIDO: 'Concluido',
  };

  return statusLabels[status] ?? status;
};
