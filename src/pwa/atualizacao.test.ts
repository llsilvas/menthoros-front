import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HORA = 60 * 60 * 1000;
const PRAZO = 15_000;
const SKIP_WAITING = { type: 'SKIP_WAITING' };

class WorkerFalso extends EventTarget {
  state: ServiceWorkerState = 'installing';
  postMessage = vi.fn();
  ouvintes = 0;

  addEventListener(...args: Parameters<EventTarget['addEventListener']>) {
    this.ouvintes += 1;
    super.addEventListener(...args);
  }

  emitir() {
    this.dispatchEvent(new Event('statechange'));
  }
}

/** Registro falso que move os workers pelas mesmas posições que o navegador usa. */
class RegistroFalso extends EventTarget {
  installing: WorkerFalso | null = null;
  waiting: WorkerFalso | null = null;
  active: WorkerFalso | null = null;
  update = vi.fn().mockResolvedValue(undefined);

  anunciar(sw = new WorkerFalso()) {
    this.installing = sw;
    this.dispatchEvent(new Event('updatefound'));
    return sw;
  }

  instalar(sw: WorkerFalso) {
    this.installing = null;
    this.waiting = sw;
    sw.state = 'installed';
    sw.emitir();
  }

  ativando(sw: WorkerFalso) {
    this.waiting = null;
    this.active = sw;
    sw.state = 'activating';
    sw.emitir();
  }

  ativar(sw: WorkerFalso) {
    if (this.waiting === sw) this.waiting = null;
    this.active = sw;
    sw.state = 'activated';
    sw.emitir();
  }

  /** Como na sonda: no `redundant`, `registration.waiting` ainda aponta para o worker descartado. */
  descartar(sw: WorkerFalso) {
    sw.state = 'redundant';
    sw.emitir();
  }

  /** Um deploy novo com outro worker já ativo: termina em espera. */
  versaoEmEspera() {
    const sw = this.anunciar();
    this.instalar(sw);
    return sw;
  }
}

function comWorkerAtivo() {
  const registro = new RegistroFalso();
  registro.active = new WorkerFalso();
  registro.active.state = 'activated';
  return registro;
}

const reload = vi.fn();
const register = vi.fn();
const localOriginal = window.location;

async function iniciar(registro: RegistroFalso) {
  register.mockResolvedValue(registro);
  const modulo = await import('./atualizacao');
  modulo.registrarServiceWorker();
  await vi.advanceTimersByTimeAsync(0);
  return modulo;
}

describe('atualizacao do service worker', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    reload.mockClear();
    register.mockReset();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } });
    Object.defineProperty(window, 'location', { configurable: true, value: { ...localOriginal, reload } });
  });
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    Object.defineProperty(window, 'location', { configurable: true, value: localOriginal });
  });

  describe('registro', () => {
    it('registra sw.js uma vez, com escopo de BASE_URL', async () => {
      await iniciar(new RegistroFalso());
      expect(register).toHaveBeenCalledTimes(1);
      expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    });

    it('uma segunda chamada não registra de novo nem cria outro intervalo de checagem', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      modulo.registrarServiceWorker();
      await vi.advanceTimersByTimeAsync(0);

      expect(register).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(HORA);
      expect(registro.update).toHaveBeenCalledTimes(1);
    });

    it('register rejeitado não vira rejeição solta nem cria intervalo de checagem', async () => {
      register.mockRejectedValue(new Error('falhou'));
      const modulo = await import('./atualizacao');
      modulo.registrarServiceWorker();
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(modulo.lerEstado().visivel).toBe(false);
    });

    it('sem serviceWorker em navigator: não registra, não cria intervalo, não lança', async () => {
      Reflect.deleteProperty(navigator, 'serviceWorker');
      const modulo = await import('./atualizacao');
      expect(() => modulo.registrarServiceWorker()).not.toThrow();
      await vi.advanceTimersByTimeAsync(0);
      expect(register).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('checa atualização a cada 60 min, e uma falha de rede não vira rejeição solta', async () => {
      const registro = comWorkerAtivo();
      registro.update.mockRejectedValue(new Error('offline'));
      await iniciar(registro);

      await vi.advanceTimersByTimeAsync(HORA - 60_000);
      expect(registro.update).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(registro.update).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(HORA);
      expect(registro.update).toHaveBeenCalledTimes(2);
    });
  });

  describe('classificação', () => {
    it('primeira instalação, de installing a activated: nunca mostra aviso', async () => {
      const registro = new RegistroFalso();
      const modulo = await iniciar(registro);
      const ouvinte = vi.fn();
      modulo.assinar(ouvinte);

      const sw = registro.anunciar();
      registro.instalar(sw);
      registro.ativando(sw);
      registro.ativar(sw);

      expect(modulo.lerEstado().visivel).toBe(false);
      expect(ouvinte).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
    });

    it('installed com active presente marca versão nova e torna o aviso visível', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const ouvinte = vi.fn();
      modulo.assinar(ouvinte);

      const sw = registro.anunciar();
      expect(modulo.lerEstado().visivel).toBe(false);
      registro.instalar(sw);

      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: false, falhou: false });
      expect(ouvinte).toHaveBeenCalledTimes(1);
    });

    it('registro com waiting já presente marca versão nova', async () => {
      const registro = comWorkerAtivo();
      registro.waiting = new WorkerFalso();
      registro.waiting.state = 'installed';
      const modulo = await iniciar(registro);
      expect(modulo.lerEstado().visivel).toBe(true);
    });

    it('registro com installing presente passa a observá-lo', async () => {
      const registro = comWorkerAtivo();
      const sw = new WorkerFalso();
      registro.installing = sw;
      const modulo = await iniciar(registro);
      expect(modulo.lerEstado().visivel).toBe(false);

      registro.instalar(sw);
      expect(modulo.lerEstado().visivel).toBe(true);
    });

    it.each(['activated', 'activating'] as const)(
      'registro só com active em %s (sem waiting nem installing): sem aviso, e o activated dele não recarrega',
      async (estado) => {
        const registro = comWorkerAtivo();
        registro.active!.state = estado;
        const modulo = await iniciar(registro);

        registro.ativar(registro.active!);

        expect(modulo.lerEstado().visivel).toBe(false);
        expect(reload).not.toHaveBeenCalled();
      },
    );

    it('o mesmo worker anunciado duas vezes recebe um listener só', async () => {
      const registro = comWorkerAtivo();
      await iniciar(registro);
      const sw = registro.anunciar();
      registro.anunciar(sw);
      expect(sw.ouvintes).toBe(1);
    });
  });

  describe('dispensa', () => {
    it('"Agora não" esconde; novo worker em espera reexibe', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      registro.versaoEmEspera();

      modulo.dispensarAtualizacao();
      expect(modulo.lerEstado().visivel).toBe(false);

      registro.versaoEmEspera();
      expect(modulo.lerEstado().visivel).toBe(true);
    });

    it('activated do pendente sem pedido desta aba reexibe e não recarrega', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      modulo.dispensarAtualizacao();

      registro.ativando(sw);
      registro.ativar(sw);

      expect(modulo.lerEstado().visivel).toBe(true);
      expect(reload).not.toHaveBeenCalled();
    });
  });

  describe('"Atualizar" conforme o estado do pendente', () => {
    it('installed: um SKIP_WAITING, nenhum reload até activated, um reload em activated', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();

      modulo.aplicarAtualizacao();
      expect(sw.postMessage).toHaveBeenCalledTimes(1);
      expect(sw.postMessage).toHaveBeenCalledWith(SKIP_WAITING);
      expect(modulo.lerEstado().aplicando).toBe(true);

      registro.ativando(sw);
      expect(reload).not.toHaveBeenCalled();
      registro.ativar(sw);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('activating: nenhum postMessage, um reload em activated', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      registro.ativando(sw);

      modulo.aplicarAtualizacao();
      expect(sw.postMessage).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();

      registro.ativar(sw);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('activated: reload direto, sem postMessage; segundo clique não recarrega de novo', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      registro.ativando(sw);
      registro.ativar(sw);

      modulo.aplicarAtualizacao();
      modulo.aplicarAtualizacao();

      expect(sw.postMessage).not.toHaveBeenCalled();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('redundant com sucessor instalando: sem reload; o sucessor recebe SKIP_WAITING ao instalar e recarrega ao ativar', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const antigo = registro.versaoEmEspera();
      const sucessor = registro.anunciar();
      registro.descartar(antigo);

      modulo.aplicarAtualizacao();
      expect(reload).not.toHaveBeenCalled();
      expect(antigo.postMessage).not.toHaveBeenCalled();
      expect(sucessor.postMessage).not.toHaveBeenCalled();

      registro.instalar(sucessor);
      expect(sucessor.postMessage).toHaveBeenCalledTimes(1);
      expect(sucessor.postMessage).toHaveBeenCalledWith(SKIP_WAITING);

      registro.ativar(sucessor);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('redundant com outro worker já em espera: ele vira pendente e recebe SKIP_WAITING', async () => {
      const registro = comWorkerAtivo();
      registro.waiting = new WorkerFalso();
      registro.waiting.state = 'installed';
      const modulo = await iniciar(registro);
      const antigo = registro.waiting;
      // Sucessor que entrou em espera sem esta aba ter visto o `updatefound` dele.
      const sucessor = new WorkerFalso();
      sucessor.state = 'installed';
      registro.waiting = sucessor;
      antigo.state = 'redundant';

      modulo.aplicarAtualizacao();
      expect(sucessor.postMessage).toHaveBeenCalledWith(SKIP_WAITING);
      expect(reload).not.toHaveBeenCalled();

      registro.ativar(sucessor);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('redundant com registration.waiting ainda apontando para ele mesmo: não é sucessor, aviso some', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      registro.descartar(sw);
      expect(registro.waiting).toBe(sw);

      modulo.aplicarAtualizacao();

      expect(sw.postMessage).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado()).toEqual({ visivel: false, aplicando: false, falhou: false });
    });

    it('redundant sem sucessor: nenhum reload, aviso some', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      registro.descartar(sw);
      registro.waiting = null;

      modulo.aplicarAtualizacao();

      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado().visivel).toBe(false);
      expect(vi.getTimerCount()).toBe(1); // só a checagem periódica: nenhum prazo foi aberto
    });

    it('sem versão pendente o clique não faz nada', async () => {
      const modulo = await iniciar(comWorkerAtivo());
      modulo.aplicarAtualizacao();
      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado().aplicando).toBe(false);
    });
  });

  describe('eventos repetidos', () => {
    it('segundo clique durante aplicando é ignorado', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();

      modulo.aplicarAtualizacao();
      modulo.aplicarAtualizacao();

      expect(sw.postMessage).toHaveBeenCalledTimes(1);
    });

    it('statechange repetido não causa segundo reload', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();

      registro.ativar(sw);
      sw.emitir();
      sw.emitir();

      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('regra única de reload (PWA-D24)', () => {
    type Intencao = 'válida' | 'vencida' | 'nenhuma';
    const casos: Array<{ intencao: Intencao; ativa: boolean; reloads: number }> = [
      { intencao: 'válida', ativa: true, reloads: 1 },
      { intencao: 'válida', ativa: false, reloads: 0 },
      { intencao: 'vencida', ativa: true, reloads: 0 },
      { intencao: 'vencida', ativa: false, reloads: 0 },
      { intencao: 'nenhuma', ativa: true, reloads: 0 },
      { intencao: 'nenhuma', ativa: false, reloads: 0 },
    ];

    it.each(casos)('intenção $intencao, activated=$ativa → $reloads reload(s)', async ({ intencao, ativa, reloads }) => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();

      if (intencao !== 'nenhuma') modulo.aplicarAtualizacao();
      // Só o relógio anda: o timer do prazo ainda não disparou, como numa aba suspensa.
      if (intencao === 'vencida') vi.setSystemTime(Date.now() + PRAZO + 1);
      if (ativa) {
        registro.ativando(sw);
        registro.ativar(sw);
        sw.emitir();
      }

      expect(reload).toHaveBeenCalledTimes(reloads);
    });
  });

  describe('duas versões que se cruzam', () => {
    it('worker mais novo chega durante aplicando: recebe SKIP_WAITING e o reload vem do anterior, que já ativava', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const anterior = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();
      registro.ativando(anterior);

      const novo = registro.versaoEmEspera();
      expect(novo.postMessage).toHaveBeenCalledWith(SKIP_WAITING);

      registro.ativar(anterior);
      expect(reload).toHaveBeenCalledTimes(1);
      registro.ativar(novo);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('worker mais novo chega durante aplicando: o reload vem do sucessor quando o anterior é descartado', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const anterior = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();

      const novo = registro.anunciar();
      registro.descartar(anterior);
      registro.instalar(novo);
      expect(novo.postMessage).toHaveBeenCalledWith(SKIP_WAITING);

      registro.ativar(novo);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('anterior descartado e sucessor que não ativa: falha em 15 s, e um novo clique tenta de novo', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const anterior = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();
      const novo = registro.anunciar();
      registro.descartar(anterior);
      registro.instalar(novo);

      await vi.advanceTimersByTimeAsync(PRAZO);
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: false, falhou: true });
      expect(reload).not.toHaveBeenCalled();

      modulo.aplicarAtualizacao();
      expect(novo.postMessage).toHaveBeenCalledTimes(2);
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: true, falhou: false });
      registro.ativar(novo);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('anterior ativa depois de substituído como pendente, sem clique: nenhum reload, aviso visível', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const anterior = registro.versaoEmEspera();
      registro.ativando(anterior);
      registro.versaoEmEspera();
      modulo.dispensarAtualizacao();

      registro.ativar(anterior);

      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado().visivel).toBe(true);
    });
  });

  describe('prazo de 15 s', () => {
    it('timer dispara, depois chega activated: sem reload; novo clique recarrega', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();

      await vi.advanceTimersByTimeAsync(PRAZO);
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: false, falhou: true });

      registro.ativar(sw);
      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: false, falhou: false });

      modulo.aplicarAtualizacao();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('activated chega com o relógio além do prazo e o timer ainda não disparou: sem reload; novo clique recarrega', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();

      vi.setSystemTime(Date.now() + PRAZO + 1);
      registro.ativar(sw);
      expect(reload).not.toHaveBeenCalled();
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: false, falhou: false });

      // O timer do clique vencido foi cancelado junto com a intenção: não marca falha depois.
      await vi.advanceTimersByTimeAsync(PRAZO);
      expect(modulo.lerEstado().falhou).toBe(false);

      modulo.aplicarAtualizacao();
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('o prazo de um clique vencido não derruba o clique seguinte', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();

      modulo.aplicarAtualizacao();
      await vi.advanceTimersByTimeAsync(PRAZO);
      expect(modulo.lerEstado().falhou).toBe(true);

      modulo.aplicarAtualizacao();
      await vi.advanceTimersByTimeAsync(PRAZO - 1);
      expect(modulo.lerEstado()).toEqual({ visivel: true, aplicando: true, falhou: false });

      registro.ativar(sw);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('nenhum timer marca falha depois do reload', async () => {
      const registro = comWorkerAtivo();
      const modulo = await iniciar(registro);
      const sw = registro.versaoEmEspera();
      modulo.aplicarAtualizacao();
      registro.ativar(sw);
      expect(reload).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(PRAZO * 2);
      expect(modulo.lerEstado().falhou).toBe(false);
    });
  });
});
