// Tipos de domínio das telas Home/Readiness do atleta.
// Espelham AtletaHomeDto e ReadinessDto do backend (GET /me/home, /me/readiness).
// Todos os campos são opcionais: o backend usa @JsonInclude(NON_NULL) e os records
// aninhados podem vir ausentes (atleta sem próximo treino / sem métricas / sem sinais).

import type { FaixaTsbStatus } from './FaixaTsb';
import type { EtapaTreino } from './TreinoPlanejado';

export interface AthleteProximoTreino {
  data?: string; // ISO date, ex.: "2026-06-18"
  tipoTreino?: string; // enum name do backend, ex.: "INTERVALADO"
  descricao?: string;
  /** Minutos inteiros (o backend converte de `Duration`); ausente quando não prescrita. */
  duracaoMin?: number;
  zonaAlvo?: string;
  tssPlanejado?: number;
  intensidadePlanejada?: number;
  /** Mesmo `EtapaTreinoDto` do detalhe do coach (com `blocoId`/`blocoRepeticoes`); ausente sem etapas. */
  etapas?: EtapaTreino[];
  /** Status de execução do planejado — PERDIDO + motivoPulo é o estado "pulado" (D1). */
  statusTreino?: string;
  motivoPulo?: string;
  /** Carimbo da declaração de pulo; `PERDIDO` sem ele é "sem registro" (R12). */
  puladoEm?: string;
}

export interface AthleteMetricasChave {
  ctl?: number;
  atl?: number;
  tsb?: number;
  tss?: number;
  volumeKm?: number; // BigDecimal no backend → number no JSON
  statusForma?: FaixaTsbStatus; // FaixaTsb resolvida pelo backend
}

export interface AthleteRealizadoHoje {
  id: string;
  fonteDados?: string;
  /** Modelo do dispositivo (Garmin); ausente quando desconhecido. */
  deviceName?: string;
  tipoTreino?: string;
  duracaoMin?: number;
  distanciaKm?: number;
  percepcaoEsforco?: number;
  sensacoes?: string[];
  feedbackAtleta?: string;
  /** Ausente = "Como foi?" ainda não respondido — é o único critério de completude (D3). */
  feedbackRegistradoEm?: string;
}

export interface AthleteHome {
  /** Hoje no fuso do atleta — a fonte de verdade do dia, nunca a data do aparelho. */
  hoje?: string;
  proximoTreino?: AthleteProximoTreino;
  realizadoHoje?: AthleteRealizadoHoje;
  metricasChave?: AthleteMetricasChave;
  /** Lesão ativa (D11): é o que faz o bloco "Lesão em acompanhamento" aparecer no check-in. */
  temLesao?: boolean;
  /** Texto da lesão ativa; omitido sem lesão ativa. */
  descricaoLesao?: string;
}

export interface AthleteReadinessFatores {
  tsbProntidao?: number;
  ctl?: number;
  atl?: number;
  ultimoRpe?: number;
}

export interface AthleteReadiness {
  score?: number; // 0–100; null quando sem sinais suficientes
  classificacao?: string;
  fatores?: AthleteReadinessFatores;
  nota?: string;
}
