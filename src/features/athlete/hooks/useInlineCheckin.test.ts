import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInlineCheckin } from './useInlineCheckin';
import type { CheckinProntidaoOutput } from '../../../types/Checkin';

const EXISTENTE = {
  id: 'c1', atletaId: 'a1', data: '2026-08-26',
  qualidadeSono: 8, humor: 8, doresMusculares: 0, nivelEnergia: 8, estresse: 0,
  readinessScore: 0.8, nivelProntidao: 'PRONTO',
} as CheckinProntidaoOutput;

function setup(checkinHoje: CheckinProntidaoOutput | null, registrar = vi.fn().mockResolvedValue(EXISTENTE)) {
  const onSaved = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useInlineCheckin({ checkinHoje, registrar, onSaved }));
  return { ...hook, registrar, onSaved };
}

describe('useInlineCheckin', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('primeiro check-in: quatro seleções não enviam nada; a quinta envia o DTO completo', async () => {
    const { result, registrar, onSaved } = setup(null);
    expect(result.current.pendentes).toBe(5);

    act(() => result.current.selecionar('qualidadeSono'));
    act(() => result.current.selecionar('humor'));
    act(() => result.current.selecionar('doresMusculares'));
    act(() => result.current.selecionar('nivelEnergia'));
    await act(async () => { await vi.runAllTimersAsync(); });
    expect(registrar).not.toHaveBeenCalled();
    expect(result.current.pendentes).toBe(1);

    act(() => result.current.selecionar('estresse'));
    await act(async () => { await vi.runAllTimersAsync(); });
    // primeiro toque em cada item = nível 1 (pior); o DTO sai mapeado por D2
    expect(registrar).toHaveBeenCalledWith({ qualidadeSono: 3, humor: 3, doresMusculares: 8, nivelEnergia: 3, estresse: 8 });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.salvo).toBe(true);
  });

  it('check-in existente: seleção derivada e um toque envia o DTO completo (com debounce)', async () => {
    const { result, registrar } = setup(EXISTENTE);
    expect(result.current.selecao).toEqual({ qualidadeSono: 3, humor: 3, doresMusculares: 3, nivelEnergia: 3, estresse: 3 });
    expect(result.current.pendentes).toBe(0);

    act(() => result.current.selecionar('humor')); // 3 → cicla para 1
    act(() => result.current.selecionar('humor')); // 1 → 2
    expect(registrar).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(registrar).toHaveBeenCalledTimes(1);
    // só o humor foi tocado: os outros quatro vão com o valor salvo, não remapeado para 3 níveis
    expect(registrar).toHaveBeenCalledWith({ qualidadeSono: 8, humor: 6, doresMusculares: 0, nivelEnergia: 8, estresse: 0 });
  });

  it('editar o sono mantém doresMusculares = 5 salvo (não vira 4) e devolve o observacoes salvo (CA23)', async () => {
    const salvo = { ...EXISTENTE, doresMusculares: 5, observacoes: 'joelho incomoda na descida' } as CheckinProntidaoOutput;
    const { result, registrar } = setup(salvo);

    act(() => result.current.selecionar('qualidadeSono')); // 3 → 1
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });

    expect(registrar).toHaveBeenCalledWith({
      qualidadeSono: 3, humor: 8, doresMusculares: 5, nivelEnergia: 8, estresse: 0,
      observacoes: 'joelho incomoda na descida',
    });
  });

  it('editar a própria dor envia o nível escolhido, não o valor salvo (CA23)', async () => {
    const salvo = { ...EXISTENTE, doresMusculares: 5 } as CheckinProntidaoOutput;
    const { result, registrar } = setup(salvo);

    act(() => result.current.selecionar('doresMusculares')); // 2 → 3 (nenhuma)
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });

    expect(registrar).toHaveBeenCalledWith({ qualidadeSono: 8, humor: 8, doresMusculares: 0, nivelEnergia: 8, estresse: 0 });
  });

  describe('flush (CA41)', () => {
    it('antes dos 600 ms envia o check-in na hora e só então resolve', async () => {
      let resolverPost: (v: CheckinProntidaoOutput) => void = () => {};
      const registrar = vi.fn().mockReturnValue(new Promise<CheckinProntidaoOutput>((r) => { resolverPost = r; }));
      const { result } = setup(EXISTENTE, registrar);

      act(() => result.current.selecionar('doresMusculares')); // 3 → 1 (fortes)
      expect(registrar).not.toHaveBeenCalled();

      let terminou = false;
      let promessa: Promise<void> = Promise.resolve();
      act(() => { promessa = result.current.flush().then(() => { terminou = true; }); });
      expect(registrar).toHaveBeenCalledTimes(1);
      expect(registrar).toHaveBeenCalledWith({ qualidadeSono: 8, humor: 8, doresMusculares: 8, nivelEnergia: 8, estresse: 0 });
      expect(terminou).toBe(false);

      await act(async () => { resolverPost(EXISTENTE); await promessa; });
      expect(terminou).toBe(true);
      // o timer descarregado não dispara de novo
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
      expect(registrar).toHaveBeenCalledTimes(1);
    });

    it('com o envio falhando resolve mesmo assim, e o erro fica no hook', async () => {
      const registrar = vi.fn().mockRejectedValue(new Error('500'));
      const { result } = setup(EXISTENTE, registrar);

      act(() => result.current.selecionar('doresMusculares'));
      await act(async () => { await expect(result.current.flush()).resolves.toBeUndefined(); });

      expect(registrar).toHaveBeenCalledTimes(1);
      expect(result.current.error).toBeInstanceOf(Error);
    });

    it('com o check-in incompleto resolve na hora, sem envio', async () => {
      const { result, registrar } = setup(null);

      act(() => result.current.selecionar('doresMusculares'));
      await act(async () => { await result.current.flush(); });

      expect(registrar).not.toHaveBeenCalled();
    });

    it('sem nada pendente resolve na hora, sem envio', async () => {
      const { result, registrar } = setup(EXISTENTE);

      await act(async () => { await result.current.flush(); });

      expect(registrar).not.toHaveBeenCalled();
    });
  });

  it('falha no POST reverte o item ao último salvo e expõe o erro', async () => {
    const registrar = vi.fn().mockRejectedValue(new Error('500'));
    const { result } = setup(EXISTENTE, registrar);

    act(() => result.current.selecionar('estresse')); // 3 → 1
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(result.current.selecao.estresse).toBe(3);
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.salvo).toBe(true); // o que está na tela é o último estado salvo
  });

});
