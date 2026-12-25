import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProvas } from './useProvas';
import { ProvaService } from '../api/services/ProvaService';
import { ApiError } from '../api/core/ApiError';

vi.mock('../api/services/ProvaService');

const recusa = new ApiError(
    { method: 'DELETE', url: '/x' },
    { url: '/x', ok: false, status: 422, statusText: '', body: { message: 'Prova ligada a uma temporada.' } },
    'Generic Error: status: 422');

describe('useProvas', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(ProvaService.listarProvas).mockResolvedValue([]);
    });

    it('depois do DELETE relê a lista: para quem não é ADMIN a prova volta como cancelada', async () => {
        const { result } = renderHook(() => useProvas());

        await act(() => result.current.deleteProva('a1', 'p1'));

        expect(ProvaService.listarProvas).toHaveBeenCalledWith('a1');
    });

    it.each(['deleteProva', 'updateProva', 'createProva'] as const)(
        '%s recusado expõe a mensagem do backend, não o erro cru', async (acao) => {
            vi.mocked(ProvaService.deletarProva).mockRejectedValue(recusa);
            vi.mocked(ProvaService.atualizarProva).mockRejectedValue(recusa);
            vi.mocked(ProvaService.criarProva).mockRejectedValue(recusa);
            const { result } = renderHook(() => useProvas());
            let lancado: unknown;

            await act(async () => {
                const chamada = acao === 'deleteProva' ? result.current.deleteProva('a1', 'p1')
                    : acao === 'updateProva' ? result.current.updateProva('a1', 'p1', {} as never)
                        : result.current.createProva('a1', {} as never);
                lancado = await chamada.catch((e: unknown) => e);
            });

            expect(result.current.error).toBe('Prova ligada a uma temporada.');
            expect((lancado as Error).message).toBe('Prova ligada a uma temporada.');
        });
});
