import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTodayWorkout } from './useTodayWorkout';
import { AthleteWorkoutTodayService } from '../../../api/services/AthleteWorkoutTodayService';
import type { TreinoHoje } from '../../../types/AthleteWorkoutToday';
import { ApiError } from '../../../api/core/ApiError';
import type { ApiRequestOptions } from '../../../api/core/ApiRequestOptions';

vi.mock('../../../api/services/AthleteWorkoutTodayService');

const TREINO_STUB: TreinoHoje = {
  hoje: '2026-08-27',
  id: 't1',
  tipoTreino: 'INTERVALADO',
  statusTreino: 'PENDENTE',
  etapas: [{ ordem: 1, alvoPrimario: 'NENHUM' }],
};

describe('useTodayWorkout', () => {
  beforeEach(() => vi.clearAllMocks());

  it('popula treino no sucesso', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(TREINO_STUB);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });

    expect(result.current.treino).toEqual(TREINO_STUB);
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('sem treino hoje (204 → undefined): estado vazio, não erro', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(undefined);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });

    expect(result.current.treino).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('popula error na falha da busca', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });

    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.loading).toBe(false);
  });

  it('pular atualiza o treino com o resultado do pulo e devolve o resultado', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(TREINO_STUB);
    const pulado: TreinoHoje = { ...TREINO_STUB, statusTreino: 'PERDIDO', motivoPulo: 'DOR' };
    vi.mocked(AthleteWorkoutTodayService.pularHoje).mockResolvedValue(pulado);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });

    let devolvido: TreinoHoje | undefined;
    await act(async () => {
      devolvido = await result.current.pular('DOR');
    });

    expect(AthleteWorkoutTodayService.pularHoje).toHaveBeenCalledWith('DOR');
    expect(result.current.treino).toEqual(pulado);
    expect(devolvido).toEqual(pulado);
  });

  it('pular sem motivo chama o serviço sem argumento', async () => {
    vi.mocked(AthleteWorkoutTodayService.pularHoje).mockResolvedValue({ ...TREINO_STUB, statusTreino: 'PERDIDO' });

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.pular();
    });

    expect(AthleteWorkoutTodayService.pularHoje).toHaveBeenCalledWith(undefined);
  });

  it('pular propaga o erro em pularError sem sobrescrever o treino já carregado', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(TREINO_STUB);
    vi.mocked(AthleteWorkoutTodayService.pularHoje).mockRejectedValue(new Error('regra de negócio'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });
    await act(async () => {
      await result.current.pular('DOR').catch(() => undefined);
    });

    expect(result.current.pularError).toBeInstanceOf(Error);
    expect(result.current.treino).toEqual(TREINO_STUB);
  });

  it('concluir atualiza o treino com o resultado (REALIZADO + realizado vinculado)', async () => {
    const concluido: TreinoHoje = { ...TREINO_STUB, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' };
    vi.mocked(AthleteWorkoutTodayService.concluirHoje).mockResolvedValue(concluido);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.concluir();
    });

    expect(result.current.treino).toEqual(concluido);
    expect(result.current.concluirError).toBeNull();
  });

  it('concluir recusado (422) expõe a mensagem do backend e mantém o treino', async () => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(TREINO_STUB);
    vi.mocked(AthleteWorkoutTodayService.concluirHoje).mockRejectedValue(erro422('Treino marcado como não feito'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.fetchTreino();
    });
    await act(async () => {
      await result.current.concluir().catch(() => undefined);
    });

    expect(result.current.concluirError?.message).toBe('Treino marcado como não feito');
    expect(result.current.treino).toEqual(TREINO_STUB);
  });

  it('declararParcial envia o corpo e atualiza o treino para PARCIAL', async () => {
    const parcial: TreinoHoje = { ...TREINO_STUB, statusTreino: 'PARCIAL', fracaoExecucao: 0.5 };
    vi.mocked(AthleteWorkoutTodayService.declararParcialHoje).mockResolvedValue(parcial);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.declararParcial({ etapasConcluidas: 2 });
    });

    expect(AthleteWorkoutTodayService.declararParcialHoje).toHaveBeenCalledWith({ etapasConcluidas: 2 });
    expect(result.current.treino).toEqual(parcial);
  });

  it('declararParcial recusado expõe a mensagem do backend', async () => {
    vi.mocked(AthleteWorkoutTodayService.declararParcialHoje).mockRejectedValue(erro422('Fração fora de (0, 1)'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.declararParcial({ duracaoFeitaMin: 60 }).catch(() => undefined);
    });

    expect(result.current.parcialError?.message).toBe('Fração fora de (0, 1)');
  });

  it('erro fora do 422 não expõe a mensagem do backend: mostra a genérica', async () => {
    vi.mocked(AthleteWorkoutTodayService.concluirHoje).mockRejectedValue(erroApi(500, 'NullPointerException em TreinoService'));
    vi.mocked(AthleteWorkoutTodayService.declararParcialHoje).mockRejectedValue(erroApi(500, 'could not execute statement'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.concluir().catch(() => undefined);
      await result.current.declararParcial({ etapasConcluidas: 1 }).catch(() => undefined);
    });

    expect(result.current.concluirError?.message).toBe('Não foi possível salvar. Tente novamente.');
    expect(result.current.parcialError?.message).toBe('Não foi possível salvar. Tente novamente.');
  });

  it('422 sem mensagem em texto cai na genérica', async () => {
    vi.mocked(AthleteWorkoutTodayService.concluirHoje).mockRejectedValue(erroApi(422, undefined));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.concluir().catch(() => undefined);
    });

    expect(result.current.concluirError?.message).toBe('Não foi possível salvar. Tente novamente.');
  });
  it.each([
    [409, 'O treino mudou. Confira e tente de novo.'],
    [422, 'A proposta não vale mais'],
  ])('confirmação recusada com %i recarrega o treino e mostra a mensagem', async (status, mensagem) => {
    vi.mocked(AthleteWorkoutTodayService.getTreinoHoje).mockResolvedValue(TREINO_STUB);
    vi.mocked(AthleteWorkoutTodayService.confirmPartialProposal).mockRejectedValue(erroApi(status, 'A proposta não vale mais'));

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.confirmProposal('t1', 'a1', 0.6);
    });

    expect(AthleteWorkoutTodayService.getTreinoHoje).toHaveBeenCalled();
    expect(result.current.proposalError?.message).toBe(mensagem);
  });

  it('exibição que falha não derruba nada', async () => {
    vi.mocked(AthleteWorkoutTodayService.markPartialProposalShown)
      .mockReturnValue(Promise.reject(new Error('rede')) as never);

    const { result } = renderHook(() => useTodayWorkout());
    act(() => result.current.markProposalShown('t1'));

    expect(result.current.proposalError).toBeNull();
  });

  it('recusa aceita atualiza o treino', async () => {
    vi.mocked(AthleteWorkoutTodayService.dismissPartialProposal).mockResolvedValue(TREINO_STUB);

    const { result } = renderHook(() => useTodayWorkout());
    await act(async () => {
      await result.current.dismissProposal('t1');
    });

    expect(result.current.treino).toEqual(TREINO_STUB);
    expect(result.current.proposalError).toBeNull();
  });

});

function erro422(message: string): ApiError {
  return erroApi(422, message);
}

function erroApi(status: number, message: string | undefined): ApiError {
  const request: ApiRequestOptions = { method: 'POST', url: '/x' };
  return new ApiError(request, { url: '/x', ok: false, status, statusText: 'Erro', body: { status, message } }, 'Erro');
}
