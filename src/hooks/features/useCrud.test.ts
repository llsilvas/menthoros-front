import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCrud } from './useCrud';
import { AtletasService } from '../../api/services/AtletasService';
import type { Atleta, CreateAtleta, UpdateAtleta } from '../../types/Atleta';
import { CONFLICT_MESSAGE, buildApiError } from '../../test/apiError';

vi.mock('../../api/services/AtletasService');

const ANA = { id: 'a1', nome: 'Ana Silva', objetivo: 'Correr 10K' } as Atleta;
const NOVO = { nome: 'Ana Souza' } as CreateAtleta;
const EDICAO: UpdateAtleta = { id: 'a1', nome: 'Ana Souza' };

async function renderLoaded() {
  const view = renderHook(() => useCrud());
  await waitFor(() => expect(view.result.current.atletas).toEqual([ANA]));
  return view;
}

describe('useCrud — gravação de atleta', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(AtletasService.listarAtletas).mockResolvedValue([ANA]);
    vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValue(ANA);
    vi.mocked(AtletasService.atualizarAtleta).mockResolvedValue(ANA);
    vi.mocked(AtletasService.cadastraAtleta).mockResolvedValue(ANA);
  });

  const recusa = buildApiError(409, { message: CONFLICT_MESSAGE, code: 'CONFLITO' });

  it.each([
    { caso: 'updateAtleta recusado no PUT', preparar: () => vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(recusa), operacao: 'update' },
    { caso: 'updateAtleta com falha no GET anterior', preparar: () => vi.mocked(AtletasService.buscarAtletaPorId).mockRejectedValue(recusa), operacao: 'update' },
    { caso: 'createAtleta recusado', preparar: () => vi.mocked(AtletasService.cadastraAtleta).mockRejectedValue(recusa), operacao: 'create' },
  ])('$caso: rejeita com o erro original, sem loading nem banner', async ({ preparar, operacao }) => {
    preparar();
    const { result } = await renderLoaded();

    let recebido: unknown;
    await act(async () => {
      const gravacao = operacao === 'update'
        ? result.current.updateAtleta('a1', EDICAO)
        : result.current.createAtleta(NOVO);
      await gravacao.catch((e: unknown) => { recebido = e; });
    });

    expect(recebido).toBe(recusa);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.atletas).toEqual([ANA]);
  });

  it('falha no GET anterior não chega a chamar o PUT', async () => {
    vi.mocked(AtletasService.buscarAtletaPorId).mockRejectedValue(recusa);
    const { result } = await renderLoaded();

    await act(async () => { await result.current.updateAtleta('a1', EDICAO).catch(() => undefined); });

    expect(AtletasService.atualizarAtleta).not.toHaveBeenCalled();
  });

  it.each(['update', 'create'])('%s com sucesso recarrega a lista', async (operacao) => {
    const { result } = await renderLoaded();
    const atualizada = { ...ANA, nome: 'Ana Souza' };
    vi.mocked(AtletasService.listarAtletas).mockResolvedValue([atualizada]);

    await act(() => operacao === 'update'
      ? result.current.updateAtleta('a1', EDICAO)
      : result.current.createAtleta(NOVO));

    expect(result.current.atletas).toEqual([atualizada]);
  });

  it('falha só na recarga não rejeita e preenche error', async () => {
    const { result } = await renderLoaded();
    vi.mocked(AtletasService.listarAtletas).mockRejectedValue(new Error('Falha ao listar'));

    await act(() => result.current.updateAtleta('a1', EDICAO));

    expect(result.current.error).toBe('Falha ao listar');
    expect(result.current.loading).toBe(false);
  });
});
