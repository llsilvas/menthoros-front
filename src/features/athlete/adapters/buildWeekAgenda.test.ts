import { describe, expect, it } from 'vitest';
import { buildWeekAgenda, weekDatesFromInicio } from './buildWeekAgenda';
import type { PlanoSemanal } from '../../../types/PlanoSemanal';
import { workoutTypeColor } from '../../../theme/activeTheme';
import type { TreinoPlanejado } from '../../../types/TreinoPlanejado';

/** Fixture tipada — nada de `as never`: o compilador tem de acusar campo fora do contrato. */
function treino(over: Partial<TreinoPlanejado> & Pick<TreinoPlanejado, 'tipoTreino' | 'dataTreino'>): TreinoPlanejado {
  return { distanciaKm: 0, diaSemana: 'SEGUNDA', ...over };
}

const HOJE = new Date(2026, 7, 26); // quarta

const plano: PlanoSemanal = {
  atletaId: 'a1', semanaInicio: '2026-08-24', semanaFim: '2026-08-30',
  volumePlanejadoKm: 42, volumeRealizadoKm: 14.5, volumeAlvoKm: 42, status: 'ATIVO',
  treinosPlanejados: [
    treino({ tipoTreino: 'FACIL', distanciaKm: 8, duracaoMin: 45, dataTreino: '2026-08-24', statusTreino: 'REALIZADO', descricao: 'Trote', zonaAlvo: 'Z2' }),
    treino({ tipoTreino: 'INTERVALADO', duracaoMin: '50 min', dataTreino: '2026-08-25', statusTreino: 'PERDIDO', puladoEm: '2026-08-25T07:00:00', ritmoAlvo: '5:00 min/km', etapas: [{ tipoEtapa: 'AQUECIMENTO', duracaoMin: 10 }] }),
    treino({ tipoTreino: 'FACIL', duracaoMin: 45, dataTreino: '2026-08-26', statusTreino: { value: 'PENDENTE', label: 'Pendente' } }),
    treino({ tipoTreino: 'LONGO', distanciaKm: 15, duracaoMin: 90, dataTreino: '2026-08-29', statusTreino: 'PENDENTE' }),
  ],
};

describe('buildWeekAgenda', () => {
  it('sete linhas, status por dia, cor por enum do backend, hoje expandido', () => {
    const agenda = buildWeekAgenda(plano, HOJE);
    expect(agenda.dias).toHaveLength(7);
    expect(agenda.dias.map((d) => d.status)).toEqual(['concluido', 'pulado', 'pendente', 'descanso', 'descanso', 'futuro', 'descanso']);
    expect(agenda.dias.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]);
    expect(agenda.contemHoje).toBe(true);
    expect(agenda.diaDaSemana).toBe(3);
    expect(agenda.dias[0].workout?.color).toBe(workoutTypeColor('FACIL'));
    expect(agenda.dias[1].workout?.color).toBe(workoutTypeColor('INTERVALADO'));
    expect(agenda.dias[3].workout).toBeNull();
  });

  it('distância: prescrita > derivada de duração × pace > ausente; nunca fabrica', () => {
    const [seg, ter, qua] = buildWeekAgenda(plano, HOJE).dias;
    expect(seg.workout?.distanceKm).toBe(8);                 // prescrita
    expect(ter.workout?.distanceKm).toBe(10);                // 50 min ÷ 5:00 min/km
    expect(ter.workout?.distanceEstimated).toBe(true);
    expect(qua.workout?.distanceKm).toBeUndefined();         // sem pace, sem distância
  });

  it('duração aceita número e "50 min"; etapas marcadas por treino', () => {
    const [seg, ter] = buildWeekAgenda(plano, HOJE).dias;
    expect(seg.workout?.durationMin).toBe(45);
    expect(ter.workout?.durationMin).toBe(50);
    expect(seg.workout?.temEtapas).toBe(false);
    expect(ter.workout?.temEtapas).toBe(true);
  });

  it('plano de outra semana (aprovado adiantado): nenhum dia é hoje e contemHoje é false', () => {
    const agenda = buildWeekAgenda({ ...plano, semanaInicio: '2026-08-31', semanaFim: '2026-09-06', treinosPlanejados: [] }, HOJE);
    expect(agenda.contemHoje).toBe(false);
    expect(agenda.dias.every((d) => !d.isToday)).toBe(true);
    expect(agenda.diaDaSemana).toBeNull();
  });

  it('treino feito hoje é concluido E hoje — o check não some no dia mais importante', () => {
    const feitoHoje = { ...plano, treinosPlanejados: [treino({ tipoTreino: 'FACIL', duracaoMin: 45, dataTreino: '2026-08-26', statusTreino: 'REALIZADO' })] };
    const dia = buildWeekAgenda(feitoHoje, HOJE).dias[2];
    expect(dia.isToday).toBe(true);
    expect(dia.status).toBe('concluido');
  });

  it('treinos feitos: contagem de realizados sobre os planejados (descanso não conta)', () => {
    const agenda = buildWeekAgenda(plano, HOJE);
    expect(agenda.treinosFeitos).toBe(1);
    expect(agenda.treinosPlanejados).toBe(4);
  });

  it('analiseDisponivel e treinoRealizadoId chegam do contrato; ausentes viram false', () => {
    const comAnalise = { ...plano, treinosPlanejados: [
      treino({ tipoTreino: 'FACIL', duracaoMin: 45, dataTreino: '2026-08-24', statusTreino: 'REALIZADO', treinoRealizadoId: 'tr1', analiseAtletaDisponivel: true }),
      treino({ tipoTreino: 'LONGO', duracaoMin: 90, dataTreino: '2026-08-25', statusTreino: 'REALIZADO', treinoRealizadoId: 'tr2' }),
    ] };
    const [seg, ter] = buildWeekAgenda(comAnalise, HOJE).dias;
    expect(seg.workout?.analiseDisponivel).toBe(true);
    expect(seg.workout?.treinoRealizadoId).toBe('tr1');
    expect(ter.workout?.analiseDisponivel).toBe(false);
  });

  it('provaId, ritmoAlvo e duracaoMinRaw chegam do contrato (prova-no-plano-semanal)', () => {
    const comProva = { ...plano, treinosPlanejados: [
      treino({
        tipoTreino: 'PROVA', distanciaKm: 21.1, duracaoMin: '01:45:00', dataTreino: '2026-08-24',
        statusTreino: 'PENDENTE', descricao: 'Meia Maratona de SP', ritmoAlvo: '4:59', provaId: 'prova-1',
      }),
    ] };
    const [seg] = buildWeekAgenda(comProva, HOJE).dias;
    expect(seg.workout?.provaId).toBe('prova-1');
    expect(seg.workout?.ritmoAlvo).toBe('4:59');
    expect(seg.workout?.duracaoMinRaw).toBe('01:45:00');
  });

  it('sem provaId (treino comum): os três campos novos ficam undefined', () => {
    const [seg] = buildWeekAgenda(plano, HOJE).dias;
    expect(seg.workout?.provaId).toBeUndefined();
    expect(seg.workout?.duracaoMinRaw).toBeUndefined();
  });

  it('weekDatesFromInicio gera segunda→domingo em horário local', () => {
    const dias = weekDatesFromInicio('2026-08-24');
    expect(dias[0].getDate()).toBe(24);
    expect(dias[6].getDate()).toBe(30);
  });
});

describe('buildWeekAgenda — entrada de declaração (3.12, A6)', () => {
  // Semana 14–20/12; treino PENDENTE no sábado (19) e PERDIDO sem registro na sexta (18).
  const semana: PlanoSemanal = {
    atletaId: 'a1', semanaInicio: '2026-12-14', semanaFim: '2026-12-20',
    volumePlanejadoKm: 20, volumeRealizadoKm: 0, volumeAlvoKm: 20, status: 'ATIVO',
    treinosPlanejados: [
      treino({ id: 't-sex', tipoTreino: 'FACIL', dataTreino: '2026-12-18', statusTreino: 'PERDIDO' }),
      treino({ id: 't-sab', tipoTreino: 'LONGO', dataTreino: '2026-12-19', statusTreino: 'PENDENTE' }),
      treino({ id: 't-dom', tipoTreino: 'FACIL', dataTreino: '2026-12-20', statusTreino: 'PENDENTE' }),
    ],
  };
  const declaravel = (p: PlanoSemanal, hoje?: Date) =>
    buildWeekAgenda(p, hoje).dias.filter((d) => d.podeDeclararPulo).map((d) => d.iso);

  it('aparelho na segunda e plano.hoje no domingo: oferece nos dias passados da semana', () => {
    expect(declaravel({ ...semana, hoje: '2026-12-20' }, new Date(2026, 11, 21))).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('aparelho no domingo e plano.hoje na segunda: semana fechada, não oferece', () => {
    expect(declaravel({ ...semana, hoje: '2026-12-21' }, new Date(2026, 11, 20))).toEqual([]);
  });

  it('sem plano.hoje: usa a data do aparelho, como antes', () => {
    expect(declaravel(semana, new Date(2026, 11, 20))).toEqual(['2026-12-18', '2026-12-19']);
    expect(declaravel(semana, new Date(2026, 11, 21))).toEqual([]);
  });

  it('plano.hoje também decide o status do dia e o "hoje" da linha', () => {
    const agenda = buildWeekAgenda({ ...semana, hoje: '2026-12-19' }, new Date(2026, 11, 21));
    expect(agenda.dias.find((d) => d.isToday)?.iso).toBe('2026-12-19');
    expect(agenda.dias.find((d) => d.iso === '2026-12-20')?.status).toBe('futuro');
  });

  it('não oferece em treino concluído nem já declarado', () => {
    const p: PlanoSemanal = { ...semana, hoje: '2026-12-20', treinosPlanejados: [
      treino({ id: 'a', tipoTreino: 'FACIL', dataTreino: '2026-12-15', statusTreino: 'REALIZADO' }),
      treino({ id: 'b', tipoTreino: 'FACIL', dataTreino: '2026-12-16', statusTreino: 'PERDIDO', puladoEm: '2026-12-16T07:00:00' }),
      treino({ id: 'c', tipoTreino: 'FACIL', dataTreino: '2026-12-17', statusTreino: 'PARCIAL' }),
    ] };
    expect(declaravel(p)).toEqual([]);
  });
});
