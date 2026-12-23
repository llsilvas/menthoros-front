import { describe, expect, it } from 'vitest';
import { formatCount } from './formatCount';

describe('formatCount', () => {
  it.each([
    [1.5, '1,5'],
    [2, '2'],
    [JSON.parse('2.000') as number, '2'],
    [0.5, '0,5'],
    [1.3, '1,3'],
    [1.333, '1,3'],
    [JSON.parse('1.500') as number, '1,5'],
    [0.04, '0'],
    [0.1 + 0.2, '0,3'],
  ])('%s → "%s"', (valor, esperado) => {
    expect(formatCount(valor)).toBe(esperado);
  });
});
