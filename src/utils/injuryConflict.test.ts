import { describe, expect, it } from 'vitest';
import { conflictCode } from './injuryConflict';
import { buildApiError } from '../test/apiError';

describe('conflictCode', () => {
  it.each([
    { caso: 'código conhecido', erro: buildApiError(409, { code: 'PEDIDO_JA_PENDENTE' }), esperado: 'PEDIDO_JA_PENDENTE' },
    { caso: 'código desconhecido', erro: buildApiError(409, { code: 'OUTRO' }), esperado: null },
    { caso: 'outro status', erro: buildApiError(500, { code: 'PEDIDO_JA_PENDENTE' }), esperado: null },
    { caso: 'corpo null', erro: buildApiError(409, null), esperado: null },
    { caso: 'erro sem resposta', erro: new Error('rede'), esperado: null },
    { caso: 'sem erro', erro: null, esperado: null },
  ])('$caso', ({ erro, esperado }) => {
    expect(conflictCode(erro)).toBe(esperado);
  });
});
