import { describe, expect, it } from 'vitest';
import { rotuloDoStatus, statusDoDia } from './dayStatus';
import type { TreinoPlanejado } from '../../../types/TreinoPlanejado';

const ONTEM = new Date(2026, 11, 19);
const HOJE = new Date(2026, 11, 20);

function treino(parcial: Partial<TreinoPlanejado>): TreinoPlanejado {
  return { tipoTreino: 'FACIL', distanciaKm: 8, diaSemana: 'SABADO', dataTreino: '2026-12-19', ...parcial };
}

describe('statusDoDia', () => {
  it('3.1: PERDIDO com puladoEm é pulado, com ou sem motivo', () => {
    expect(statusDoDia(treino({ statusTreino: 'PERDIDO', puladoEm: '2026-12-19T07:00:00', motivoPulo: 'DOR' }), ONTEM, HOJE)).toBe('pulado');
    expect(statusDoDia(treino({ statusTreino: 'PERDIDO', puladoEm: '2026-12-19T07:00:00' }), ONTEM, HOJE)).toBe('pulado');
  });

  it('3.1: PERDIDO sem puladoEm é sem registro, mesmo com motivo (o marcador é o carimbo)', () => {
    expect(statusDoDia(treino({ statusTreino: 'PERDIDO' }), ONTEM, HOJE)).toBe('sem_registro');
    expect(statusDoDia(treino({ statusTreino: 'PERDIDO', motivoPulo: 'DOR' }), ONTEM, HOJE)).toBe('sem_registro');
  });
});

describe('rotuloDoStatus', () => {
  it('3.1/E4: declarado com motivo → "pulado · <motivo>"', () => {
    expect(rotuloDoStatus(treino({ statusTreino: 'PERDIDO', puladoEm: '2026-12-19T07:00:00', motivoPulo: 'DOR' }))).toBe('pulado · dor');
  });

  it('3.1/E4: declarado sem motivo → "pulado"', () => {
    expect(rotuloDoStatus(treino({ statusTreino: 'PERDIDO', puladoEm: '2026-12-19T07:00:00' }))).toBe('pulado');
  });

  it('3.1/Q8: PERDIDO sem declaração → "sem registro", nunca "pulado"', () => {
    expect(rotuloDoStatus(treino({ statusTreino: 'PERDIDO' }))).toBe('sem registro');
  });

  it('fora do PERDIDO não há rótulo', () => {
    expect(rotuloDoStatus(treino({ statusTreino: 'PENDENTE' }))).toBeNull();
    expect(rotuloDoStatus(treino({ statusTreino: 'REALIZADO' }))).toBeNull();
  });
});
