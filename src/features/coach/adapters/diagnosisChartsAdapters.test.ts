import { describe, expect, it } from 'vitest';
import { addDays, format, parseISO } from 'date-fns';
import {
  adherenceTone,
  buildAdherenceTile,
  assessAcwrConfidence,
  buildAdherenceWindowFromAderencia4Semanas,
  buildWeeklyDiagnosis,
  classifyGaps,
  calculateLoadDelta7d,
  describeWeek,
  detectDataGaps,
  formatGapCaption,
  isFieldAvailable,
} from './diagnosisChartsAdapters';
import type { AderenciasSemanalDto, DistanceSummaryDto, PmcPontoRaw } from '../../../types/AtletaPerfilCoach';
import type { DataGap } from '../types/CoachInbox';

const d = (iso: string) => parseISO(iso);

/** Série diária densa de `inicio` a `fim`; `tssDe(dia)` decide o TSS de cada dia. */
function serie(inicio: string, fim: string, tssDe: (iso: string) => number): PmcPontoRaw[] {
  const pontos: PmcPontoRaw[] = [];
  for (let dia = d(inicio); dia <= d(fim); dia = addDays(dia, 1)) {
    const iso = format(dia, 'yyyy-MM-dd');
    pontos.push({ data: iso, ctl: 40, atl: 40, tsb: 0, tss: tssDe(iso) });
  }
  return pontos;
}

const dentro = (iso: string, de: string, ate: string) => iso >= de && iso <= ate;

describe('detectDataGaps', () => {
  it('marca a lacuna entre dois treinos (60 dias)', () => {
    const pmc = serie('2026-07-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 50));
    expect(detectDataGaps(pmc, d('2026-09-28'))).toEqual([
      { start: '2026-07-16', end: '2026-09-13', days: 60, open: false, kind: 'SEM_REGISTRO' },
    ]);
  });

  it('funciona com série esparsa (dias omitidos)', () => {
    const pmc: PmcPontoRaw[] = [
      { data: '2026-07-15', ctl: 40, atl: 40, tsb: 0, tss: 50 },
      { data: '2026-09-14', ctl: 20, atl: 10, tsb: 10, tss: 40 },
    ];
    expect(detectDataGaps(pmc, d('2026-09-14'))[0]).toMatchObject({ start: '2026-07-16', end: '2026-09-13', days: 60 });
  });

  it('descanso de 9 dias não é lacuna', () => {
    const pmc = serie('2026-09-01', '2026-09-28', (iso) => (dentro(iso, '2026-09-10', '2026-09-18') ? 0 : 50));
    expect(detectDataGaps(pmc, d('2026-09-28'))).toEqual([]);
  });

  it('lacuna em aberto vai até hoje', () => {
    const pmc = serie('2026-09-01', '2026-09-28', (iso) => (iso <= '2026-09-16' ? 50 : 0));
    expect(detectDataGaps(pmc, d('2026-09-28'))).toEqual([
      { start: '2026-09-17', end: '2026-09-28', days: 12, open: true, kind: 'SEM_REGISTRO' },
    ]);
  });

  it('início de histórico sem treino não é lacuna', () => {
    const pmc = serie('2026-08-01', '2026-09-28', (iso) => (iso >= '2026-09-01' ? 50 : 0));
    expect(detectDataGaps(pmc, d('2026-09-28'))).toEqual([]);
  });

  it('sem treino nenhum → sem lacunas', () => {
    expect(detectDataGaps([], d('2026-09-28'))).toEqual([]);
  });
});

describe('buildWeeklyDiagnosis — km por semana (distanceSummary)', () => {
  const hoje = d('2026-09-28'); // segunda
  const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 10));
  const gaps = detectDataGaps(pmc, hoje);
  const distancia: DistanceSummaryDto = {
    weekly: [
      { weekStart: '2026-08-17', distanceKm: 0 },
      { weekStart: '2026-09-21', distanceKm: 3.7 },
      { weekStart: '2026-09-28', distanceKm: 5 },
    ],
    last7DaysKm: 5,
    previous7DaysKm: 3.7,
  };

  it('casa o km pela segunda-feira da semana', () => {
    const semanas = buildWeeklyDiagnosis(pmc, [], gaps, hoje, 8, distancia);
    expect(semanas.find((s) => s.weekStart === '2026-09-21')?.distanceKm).toBe(3.7);
    expect(semanas.find((s) => s.weekStart === '2026-09-28')?.distanceKm).toBe(5);
  });

  it('semana dentro de lacuna não tem barra de km, como a de TSS', () => {
    const semanas = buildWeeklyDiagnosis(pmc, [], gaps, hoje, 8, distancia);
    expect(semanas.find((s) => s.weekStart === '2026-08-17')?.distanceKm).toBeNull();
  });

  it('sem distanceSummary, km fica null em todas as semanas', () => {
    expect(buildWeeklyDiagnosis(pmc, [], gaps, hoje).every((s) => s.distanceKm === null)).toBe(true);
  });

  it('só com km (sem PMC nem plano) ainda monta as semanas', () => {
    expect(buildWeeklyDiagnosis([], [], [], hoje, 8, distancia)).toHaveLength(8);
  });
});

describe('buildWeeklyDiagnosis', () => {
  const hoje = d('2026-09-28'); // segunda
  const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 10));
  const gaps = detectDataGaps(pmc, hoje);
  const aderencia: AderenciasSemanalDto[] = [
    { semanaInicio: '2026-09-21', totalPlanejado: 4, totalRealizado: 2, percentual: 50 },
    { semanaInicio: '2026-07-06', totalPlanejado: 4, totalRealizado: 4, percentual: 100 },
  ];
  const semanas = buildWeeklyDiagnosis(pmc, aderencia, gaps, hoje);

  it('8 semanas em ordem cronológica, a última é a atual — a cobertura de aderenciaSemanal no perfil', () => {
    expect(semanas).toHaveLength(8);
    expect(semanas[0].weekStart).toBe('2026-08-10');
    expect(semanas[7]).toMatchObject({ weekStart: '2026-09-28', label: '28/09', current: true });
  });

  it('semana inteira na lacuna não tem carga', () => {
    const agosto = semanas.find((s) => s.weekStart === '2026-08-10');
    expect(agosto).toMatchObject({ noData: true, tss: null, activeDays: null });
  });

  it('semana parcial na lacuna mantém a carga real', () => {
    const julho = buildWeeklyDiagnosis(pmc, aderencia, gaps, hoje, 12).find((s) => s.weekStart === '2026-07-13');
    expect(julho).toMatchObject({ noData: false, tss: 30, activeDays: 3 });
  });

  it('conta dias com treino, não treinos: o ponto PMC já é o agregado do dia', () => {
    // Dois treinos no mesmo dia chegam como um ponto só, com o TSS somado.
    const umDia: PmcPontoRaw[] = [{ data: '2026-09-22', ctl: 40, atl: 40, tsb: 0, tss: 120 }];
    const semana = buildWeeklyDiagnosis(umDia, [], [], hoje).find((s) => s.weekStart === '2026-09-21');
    expect(semana).toMatchObject({ tss: 120, activeDays: 1 });
  });

  it('lacuna aberta cobre a semana atual qualquer que seja o horário do acesso', () => {
    const pmcAberto = serie('2026-08-01', '2026-09-16', () => 30);
    const madrugada = new Date(2026, 8, 28, 0, 5);
    const tarde = new Date(2026, 8, 28, 15, 30);
    const deMadrugada = buildWeeklyDiagnosis(pmcAberto, [], detectDataGaps(pmcAberto, madrugada), madrugada);
    const deTarde = buildWeeklyDiagnosis(pmcAberto, [], detectDataGaps(pmcAberto, tarde), tarde);
    expect(deTarde).toEqual(deMadrugada);
    expect(deTarde[7]).toMatchObject({ weekStart: '2026-09-28', noData: true, tss: null });
  });

  it('cruza a adesão pela segunda-feira da semana', () => {
    expect(semanas.find((s) => s.weekStart === '2026-09-21')).toMatchObject({ adherence: 50, completed: 2, planned: 4 });
    expect(semanas.find((s) => s.weekStart === '2026-09-14')).toMatchObject({ adherence: null, planned: null });
  });

  it('sem PMC e sem aderência → vazio', () => {
    expect(buildWeeklyDiagnosis([], [], [], hoje)).toEqual([]);
  });
});

describe('buildAdherenceWindowFromAderencia4Semanas', () => {
  it('mapeia o campo do perfil (semana atual + 3 anteriores, do backend) para o formato do tile', () => {
    expect(buildAdherenceWindowFromAderencia4Semanas({ realizado: 5, planejado: 16, percentual: 31.25 }))
      .toEqual({ percent: 31, completed: 5, planned: 16, weeks: 4 });
  });

  it('sem treino devido na janela (campo ausente) → null, nunca 0%', () => {
    expect(buildAdherenceWindowFromAderencia4Semanas(null)).toBeNull();
    expect(buildAdherenceWindowFromAderencia4Semanas(undefined)).toBeNull();
  });
});

describe('calculateLoadDelta7d', () => {
  const hoje = d('2026-09-28');

  it('compara TSS dos últimos 7 dias com os 7 anteriores', () => {
    const pmc = serie('2026-09-15', '2026-09-28', (iso) => (iso >= '2026-09-22' ? 15 : 10));
    expect(calculateLoadDelta7d(pmc, hoje)).toBe(50);
  });

  it('sem base anterior → null', () => {
    const pmc = serie('2026-09-15', '2026-09-28', (iso) => (iso >= '2026-09-22' ? 15 : 0));
    expect(calculateLoadDelta7d(pmc, hoje)).toBeNull();
  });
});

describe('assessAcwrConfidence', () => {
  const hoje = d('2026-09-28');

  it('histórico curto → BAIXA', () => {
    const pmc = serie('2026-09-10', '2026-09-28', () => 50);
    expect(assessAcwrConfidence(pmc, [], hoje).level).toBe('BAIXA');
  });

  it('lacuna tocando os últimos 28 dias → BAIXA com motivo', () => {
    const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 50));
    const r = assessAcwrConfidence(pmc, detectDataGaps(pmc, hoje), hoje);
    expect(r).toEqual({ level: 'BAIXA', reason: 'Base crônica incompleta: 60 dias sem treinos registrados' });
  });

  it('série densa que começa com zeros: a pausa ficou fora do recorte, então a base não existe → BAIXA', () => {
    // 87 dias com TSS 0 e 3 dias de retorno: o último treino antes da pausa não veio no payload.
    const pmc = serie('2026-07-01', '2026-09-28', (iso) => (iso >= '2026-09-26' ? 60 : 0));
    const r = assessAcwrConfidence(pmc, detectDataGaps(pmc, hoje), hoje);
    expect(r.level).toBe('BAIXA');
  });

  it('série esparsa com o mesmo retorno → BAIXA', () => {
    const pmc = serie('2026-09-26', '2026-09-28', () => 60);
    expect(assessAcwrConfidence(pmc, detectDataGaps(pmc, hoje), hoje).level).toBe('BAIXA');
  });

  it('base completa → ALTA', () => {
    const pmc = serie('2026-06-01', '2026-09-28', () => 50);
    expect(assessAcwrConfidence(pmc, [], hoje)).toEqual({ level: 'ALTA', reason: null });
  });
});

describe('adherenceTone', () => {
  it('escala da Proposta em 4 faixas (BVA)', () => {
    expect(adherenceTone(90)).toBe('success');
    expect(adherenceTone(89)).toBe('neutral');
    expect(adherenceTone(70)).toBe('neutral');
    expect(adherenceTone(69)).toBe('warning');
    expect(adherenceTone(40)).toBe('warning');
    expect(adherenceTone(39)).toBe('danger');
  });
});

describe('formatGapCaption', () => {
  it('lacuna fechada e aberta', () => {
    expect(formatGapCaption({ start: '2026-07-16', end: '2026-09-13', days: 60, open: false, kind: 'SEM_REGISTRO' }))
      .toBe('Sem treinos registrados de 16/07 a 13/09 (60 dias)');
    expect(formatGapCaption({ start: '2026-09-17', end: '2026-09-28', days: 12, open: true, kind: 'SEM_REGISTRO' }))
      .toBe('Sem treinos registrados desde 17/09 (12 dias)');
  });
});

describe('isFieldAvailable', () => {
  it('campo listado em avisos é indisponível (a consulta falhou no backend)', () => {
    expect(isFieldAvailable(['aderenciaSemanal'], 'aderenciaSemanal')).toBe(false);
    expect(isFieldAvailable(['aderenciaSemanal'], 'pmc')).toBe(true);
  });

  it('sem avisos → disponível', () => {
    expect(isFieldAvailable(null, 'pmc')).toBe(true);
    expect(isFieldAvailable(undefined, 'pmc')).toBe(true);
  });
});

describe('buildAdherenceTile', () => {
  const janela = { percent: 31, completed: 5, planned: 16, weeks: 4 };

  it('janela do perfil tem prioridade sobre o roster', () => {
    expect(buildAdherenceTile(janela, true, 90)).toEqual({ value: '31%', delta: '5 de 16 treinos planejados', tone: 'danger' });
  });

  it('sem janela, usa o roster (perfil ainda não carregou)', () => {
    expect(buildAdherenceTile(null, true, 88)).toEqual({ value: '88%', delta: 'Últimas 4 semanas', tone: 'neutral' });
  });

  it('consulta que falhou → indisponível, mesmo com roster', () => {
    expect(buildAdherenceTile(null, false, 88)).toEqual({ value: '—', delta: 'Dado indisponível', tone: 'neutral' });
  });

  it('sem janela e sem roster → sem treino vencido na janela', () => {
    expect(buildAdherenceTile(null, true, null)).toEqual({ value: '—', delta: 'Sem treino vencido na janela', tone: 'neutral' });
  });
});

/**
 * Captura de 29/09: "Sem treinos registrados de 15/07 a 14/09" ao lado de semanas com 75–100% de
 * adesão. A lacuna vem só do TSS; treino sem TSS (manual, sem FC/potência) some da série PMC.
 */
describe('classifyGaps', () => {
  const gap: DataGap = { start: '2026-07-16', end: '2026-09-13', days: 60, open: false, kind: 'SEM_REGISTRO' };

  it('treino realizado dentro da lacuna → SEM_TSS', () => {
    const aderencia = [{ semanaInicio: '2026-08-10', totalPlanejado: 4, totalRealizado: 3, percentual: 75 }];
    expect(classifyGaps([gap], aderencia, null)[0].kind).toBe('SEM_TSS');
  });

  it('km dentro da lacuna → SEM_TSS', () => {
    const distance: DistanceSummaryDto = { weekly: [{ weekStart: '2026-08-17', distanceKm: 12 }], last7DaysKm: 0, previous7DaysKm: 0 };
    expect(classifyGaps([gap], [], distance)[0].kind).toBe('SEM_TSS');
  });

  it('plano sem realização e km zero continuam SEM_REGISTRO', () => {
    const aderencia = [{ semanaInicio: '2026-08-10', totalPlanejado: 4, totalRealizado: 0, percentual: 0 }];
    const distance: DistanceSummaryDto = { weekly: [{ weekStart: '2026-08-17', distanceKm: 0 }], last7DaysKm: 0, previous7DaysKm: 0 };
    expect(classifyGaps([gap], aderencia, distance)[0].kind).toBe('SEM_REGISTRO');
  });

  /**
   * Codex (/qa 29/09): a semana de 14/09 contém o último treino (15/09) ANTES da lacuna que começa
   * em 16/09. Contá-la como "houve treino na lacuna" rotulava uma pausa real como "sem TSS".
   */
  it('semana que só toca a borda da lacuna não reclassifica', () => {
    const aberta: DataGap = { start: '2026-09-16', end: '2026-09-29', days: 14, open: true, kind: 'SEM_REGISTRO' };
    const aderencia = [{ semanaInicio: '2026-09-14', totalPlanejado: 4, totalRealizado: 1, percentual: 25 }];
    const distance: DistanceSummaryDto = { weekly: [{ weekStart: '2026-09-14', distanceKm: 8 }], last7DaysKm: 0, previous7DaysKm: 0 };
    expect(classifyGaps([aberta], aderencia, distance)[0].kind).toBe('SEM_REGISTRO');
  });

  it('treino fora da lacuna não reclassifica', () => {
    const aderencia = [{ semanaInicio: '2026-09-21', totalPlanejado: 4, totalRealizado: 4, percentual: 100 }];
    expect(classifyGaps([gap], aderencia, null)[0].kind).toBe('SEM_REGISTRO');
  });
});

describe('buildWeeklyDiagnosis — lacuna de TSS com treino', () => {
  const hoje = d('2026-09-28');
  const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 10));
  const aderencia = [{ semanaInicio: '2026-08-10', totalPlanejado: 4, totalRealizado: 3, percentual: 75 }];
  const distance: DistanceSummaryDto = { weekly: [{ weekStart: '2026-08-10', distanceKm: 12 }], last7DaysKm: 0, previous7DaysKm: 0 };
  const gaps = classifyGaps(detectDataGaps(pmc, hoje), aderencia, distance);

  it('semana com treino não é "sem registro": mantém adesão e km, sem TSS', () => {
    const semana = buildWeeklyDiagnosis(pmc, aderencia, gaps, hoje, 8, distance).find((s) => s.weekStart === '2026-08-10');
    expect(semana).toMatchObject({ noData: false, tss: null, adherence: 75, distanceKm: 12 });
  });

  it('semana da mesma lacuna sem treino continua "sem registro"', () => {
    const semana = buildWeeklyDiagnosis(pmc, aderencia, gaps, hoje, 8, distance).find((s) => s.weekStart === '2026-08-24');
    expect(semana).toMatchObject({ noData: true, tss: null });
  });
});

describe('textos da lacuna SEM_TSS', () => {
  const semTss: DataGap = { start: '2026-07-16', end: '2026-09-13', days: 60, open: false, kind: 'SEM_TSS' };

  it('legenda', () => {
    expect(formatGapCaption(semTss)).toBe('Treinos sem carga (TSS) registrada de 16/07 a 13/09 (60 dias)');
    expect(formatGapCaption({ ...semTss, open: true, end: '2026-09-28', days: 75 })).toBe('Treinos sem carga (TSS) registrada desde 16/07 (75 dias)');
  });

  it('motivo do ACWR', () => {
    const hoje = d('2026-09-28');
    const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-07-16', '2026-09-13') ? 0 : 50));
    expect(assessAcwrConfidence(pmc, [semTss], hoje).reason).toBe('Base crônica incompleta: 60 dias sem carga (TSS) registrada');
  });
});

describe('contagem fracionária (execução parcial, D13)', () => {
  const hoje = d('2026-09-28');
  const disponivel = { adherenceAvailable: true, pmcAvailable: true };
  const semanaCom = (totalRealizado: number) =>
    buildWeeklyDiagnosis([], [{ semanaInicio: '2026-09-21', totalPlanejado: 4, totalRealizado, percentual: 38 }], [], hoje)
      .find((s) => s.weekStart === '2026-09-21')!;

  it('tooltip da semana: "1,5 de 4"; inteiro sem casa: "2 de 4"', () => {
    expect(describeWeek(semanaCom(1.5), disponivel).adherence).toBe('Adesão 38% (1,5 de 4)');
    expect(describeWeek(semanaCom(2), disponivel).adherence).toBe('Adesão 38% (2 de 4)');
  });

  it('tooltip da semana sem contagem de realizados: omite o "X de N" em vez de mostrar "0 de 4"', () => {
    expect(describeWeek({ ...semanaCom(2), completed: null }, disponivel).adherence).toBe('Adesão 38%');
  });

  it('tile de aderência: "1,5 de 4 treinos planejados"; inteiro: "2 de 4"', () => {
    const janela = buildAdherenceWindowFromAderencia4Semanas({ realizado: 1.5, planejado: 4, percentual: 38 });
    expect(buildAdherenceTile(janela, true, null).delta).toBe('1,5 de 4 treinos planejados');
    expect(buildAdherenceTile({ percent: 50, completed: 2, planned: 4, weeks: 4 }, true, null).delta).toBe('2 de 4 treinos planejados');
  });

  it('semana só com um parcial de 0,5 conta como semana com treino', () => {
    const pmc = serie('2026-06-01', '2026-09-28', (iso) => (dentro(iso, '2026-09-14', '2026-09-28') ? 0 : 10));
    const aderencia = [{ semanaInicio: '2026-09-21', totalPlanejado: 4, totalRealizado: 0.5, percentual: 13 }];
    const semana = buildWeeklyDiagnosis(pmc, aderencia, detectDataGaps(pmc, hoje), hoje).find((s) => s.weekStart === '2026-09-21');
    expect(semana).toMatchObject({ noData: false, completed: 0.5 });
  });
});
