import { describe, expect, it } from 'vitest';
import { describeAthleteSaveError } from './describeAthleteSaveError';
import { CONFLICT_MESSAGE, buildApiError } from '../../../test/apiError';

const DEFAULT_MESSAGE = 'Não foi possível salvar o atleta. Tente novamente.';

describe('describeAthleteSaveError', () => {
  it.each([
    { caso: '409 com message', status: 409, body: { message: CONFLICT_MESSAGE }, esperado: CONFLICT_MESSAGE },
    { caso: '400 com fields, na ordem do corpo', status: 400, body: { fields: { pesoKg: 'Peso máximo é 300kg', alturaCm: 'Altura mínima é 100cm' } }, esperado: 'Revise os dados informados: Peso máximo é 300kg; Altura mínima é 100cm' },
    { caso: 'fields com a mesma mensagem', status: 400, body: { fields: { a: 'Valor inválido', b: 'Valor inválido' } }, esperado: 'Revise os dados informados: Valor inválido' },
    { caso: 'message e fields juntos', status: 400, body: { message: 'E-mail já usado', fields: { email: 'Email inválido' } }, esperado: 'E-mail já usado' },
    { caso: 'message em branco com fields', status: 400, body: { message: '  ', fields: { email: 'Email inválido' } }, esperado: 'Revise os dados informados: Email inválido' },
    { caso: 'message vazia sem fields', status: 400, body: { message: '' }, esperado: DEFAULT_MESSAGE },
    { caso: 'fields com valores não string ou vazios', status: 400, body: { fields: { a: null, b: 3, c: ' ', d: 'Email inválido' } }, esperado: 'Revise os dados informados: Email inválido' },
    { caso: 'fields sem nenhum valor útil', status: 400, body: { fields: { a: undefined, b: '' } }, esperado: DEFAULT_MESSAGE },
    { caso: 'fields vazio', status: 400, body: { fields: {} }, esperado: DEFAULT_MESSAGE },
    { caso: 'fields null', status: 400, body: { fields: null }, esperado: DEFAULT_MESSAGE },
    { caso: 'fields como texto', status: 400, body: { fields: 'erro' }, esperado: DEFAULT_MESSAGE },
    { caso: 'corpo null', status: 409, body: null, esperado: DEFAULT_MESSAGE },
    { caso: 'corpo undefined', status: 409, body: undefined, esperado: DEFAULT_MESSAGE },
    { caso: 'corpo HTML de proxy', status: 413, body: '<html>Request Entity Too Large</html>', esperado: DEFAULT_MESSAGE },
    { caso: '500 sem corpo', status: 500, body: undefined, esperado: DEFAULT_MESSAGE },
    { caso: '500 com message', status: 500, body: { message: 'Erro interno' }, esperado: DEFAULT_MESSAGE },
    { caso: '503 com message', status: 503, body: { message: 'Indisponível' }, esperado: DEFAULT_MESSAGE },
  ])('$caso', ({ status, body, esperado }) => {
    expect(describeAthleteSaveError(buildApiError(status, body)).message).toBe(esperado);
  });

  it.each([new Error('Network Error'), 'texto', undefined])('erro que não é ApiError: texto padrão', (erro) => {
    expect(describeAthleteSaveError(erro)).toEqual({ message: DEFAULT_MESSAGE });
  });

  it.each([409, 500])('devolve o code do corpo no %i', (status) => {
    expect(describeAthleteSaveError(buildApiError(status, { code: 'LESAO_REPORTADA_NAO_VISTA' })).code).toBe('LESAO_REPORTADA_NAO_VISTA');
  });

  it('code que não é string é ignorado', () => {
    expect(describeAthleteSaveError(buildApiError(409, { code: 42 })).code).toBeUndefined();
  });

  it('409 LESAO_REPORTADA_NAO_VISTA vira o texto do treinador, sem o da mensagem do servidor', () => {
    const erro = buildApiError(409, { code: 'LESAO_REPORTADA_NAO_VISTA', message: 'O atleta reportou dor ou lesão e o treinador ainda não deu ciência.' });
    expect(describeAthleteSaveError(erro)).toEqual({
      message: 'Este atleta reportou uma lesão que você ainda não viu. Dê ciência no Inbox antes de liberar.',
      code: 'LESAO_REPORTADA_NAO_VISTA',
    });
  });
});
