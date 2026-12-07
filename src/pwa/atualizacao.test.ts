import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { registerSW } from 'virtual:pwa-register';

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn() }));

const updateSW = vi.fn().mockResolvedValue(undefined);

async function carregar() {
  vi.resetModules();
  const modulo = await import('./atualizacao');
  modulo.registrarServiceWorker();
  const opcoes = vi.mocked(registerSW).mock.calls.at(-1)![0]!;
  return { modulo, opcoes };
}

describe('atualizacao do service worker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(registerSW).mockReset().mockReturnValue(updateSW);
    updateSW.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('registra imediatamente e começa sem versão nova', async () => {
    const { modulo, opcoes } = await carregar();
    expect(opcoes.immediate).toBe(true);
    expect(modulo.haVersaoNova()).toBe(false);
  });

  it('onNeedRefresh marca versão nova e avisa os assinantes', async () => {
    const { modulo, opcoes } = await carregar();
    const ouvinte = vi.fn();
    modulo.assinar(ouvinte);

    opcoes.onNeedRefresh!();

    expect(modulo.haVersaoNova()).toBe(true);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  it('dispensar esconde até um novo onNeedRefresh', async () => {
    const { modulo, opcoes } = await carregar();
    opcoes.onNeedRefresh!();
    modulo.dispensarAtualizacao();
    expect(modulo.haVersaoNova()).toBe(false);

    opcoes.onNeedRefresh!();
    expect(modulo.haVersaoNova()).toBe(true);
  });

  it('aplicar chama updateSW(true) uma vez', async () => {
    const { modulo } = await carregar();
    modulo.aplicarAtualizacao();
    expect(updateSW).toHaveBeenCalledTimes(1);
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('checa atualização a cada 60 min, e uma falha de rede não vira rejeição solta', async () => {
    const { opcoes } = await carregar();
    const update = vi.fn().mockRejectedValue(new Error('offline'));
    opcoes.onRegisteredSW!('/sw.js', { update } as unknown as ServiceWorkerRegistration);

    await vi.advanceTimersByTimeAsync(59 * 60 * 1000);
    expect(update).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('sem registration não cria intervalo', async () => {
    const { opcoes } = await carregar();
    opcoes.onRegisteredSW!('/sw.js', undefined);
    expect(vi.getTimerCount()).toBe(0);
  });
});
