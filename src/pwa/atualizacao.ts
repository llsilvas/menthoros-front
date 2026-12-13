import { useSyncExternalStore } from 'react';

/**
 * Atualização do PWA pela API nativa de service worker (design da change add-pwa-update-notice).
 *
 * Regra única de reload: a aba só recarrega com um clique em "Atualizar" **nesta aba**, ainda
 * dentro do prazo, **e** um worker de versão nova em `activated`. Nada mais recarrega: nem outra
 * aba, nem evento do service worker. `controllerchange` não é usado — a aba sem controller (primeira
 * visita) não o recebe, e as outras o recebem quando qualquer aba atualiza.
 */

const INTERVALO_CHECAGEM_MS = 60 * 60 * 1000;
const PRAZO_ATUALIZACAO_MS = 15_000;

export interface EstadoAtualizacao {
  visivel: boolean;
  /** Clicou "Atualizar" nesta aba e ainda não recarregou. */
  aplicando: boolean;
  /** O clique não resultou em ativação dentro do prazo. */
  falhou: boolean;
}

// Estado de módulo, não de React: a versão nova pode chegar antes de qualquer rota autenticada
// montar (login, callback OIDC), e o aviso precisa encontrá-la ao chegar.
let estado: EstadoAtualizacao = { visivel: false, aplicando: false, falhou: false };
let registro: ServiceWorkerRegistration | undefined;
/** O worker de versão nova mais recente que esta aba conhece. */
let pendente: ServiceWorker | undefined;
/** `Date.now()` e não `performance.now()`, que pode não contar o tempo de suspensão do sistema. */
let prazo = 0;
let timerDoPrazo: ReturnType<typeof setTimeout> | undefined;
let recarregando = false;
let registroPedido = false;

const observados = new WeakSet<ServiceWorker>();
/** Classificação feita uma vez, em `installed`: `true` é versão nova, `false` é primeira instalação. */
const ehVersaoNova = new WeakMap<ServiceWorker, boolean>();
const ouvintes = new Set<() => void>();

function definir(mudanca: Partial<EstadoAtualizacao>) {
  const novo = { ...estado, ...mudanca };
  if (novo.visivel === estado.visivel && novo.aplicando === estado.aplicando && novo.falhou === estado.falhou) return;
  estado = novo;
  ouvintes.forEach((ouvinte) => ouvinte());
}

/** Único ponto de reload do módulo, sempre atrás de um clique desta aba. */
function recarregar() {
  if (recarregando) return;
  recarregando = true;
  clearTimeout(timerDoPrazo);
  window.location.reload();
}

const intencaoValida = () => estado.aplicando && Date.now() <= prazo;

function abrirIntencao() {
  clearTimeout(timerDoPrazo);
  prazo = Date.now() + PRAZO_ATUALIZACAO_MS;
  const prazoDesteClique = prazo;
  definir({ aplicando: true, falhou: false });
  timerDoPrazo = setTimeout(() => {
    // O timer pertence ao clique que o criou: não derruba um clique posterior nem age após o reload.
    if (recarregando || prazo !== prazoDesteClique || !estado.aplicando) return;
    definir({ aplicando: false, falhou: true, visivel: true });
  }, PRAZO_ATUALIZACAO_MS);
}

function pedirAtivacao(sw: ServiceWorker) {
  sw.postMessage({ type: 'SKIP_WAITING' });
}

function tornarPendente(sw: ServiceWorker) {
  ehVersaoNova.set(sw, true);
  pendente = sw;
  definir({ visivel: true, falhou: false });
  // A intenção de um clique ainda válido passa para a versão mais nova.
  if (intencaoValida()) pedirAtivacao(sw);
}

function aoMudarDeEstado(sw: ServiceWorker) {
  if (sw.state === 'installed' && !ehVersaoNova.has(sw)) {
    // Com outro worker ativo é deploy; sem nenhum, é a primeira instalação, que nunca avisa.
    if (registro?.active && registro.active !== sw) tornarPendente(sw);
    else ehVersaoNova.set(sw, false);
    return;
  }
  if (sw.state !== 'activated' || !ehVersaoNova.get(sw)) return;

  // O prazo é conferido aqui e não só no timer: uma aba suspensa pode processar o `activated`
  // antes do callback do timeout, e a ordem dos dois não pode decidir se há reload.
  if (intencaoValida()) {
    recarregar();
    return;
  }
  // Outra aba atualizou, ou o clique daqui venceu: esta aba ficou para trás e volta a avisar.
  clearTimeout(timerDoPrazo);
  definir({ aplicando: false, falhou: false, visivel: true });
}

function observar(sw: ServiceWorker) {
  if (observados.has(sw)) return;
  observados.add(sw);
  sw.addEventListener('statechange', () => aoMudarDeEstado(sw));
}

function aoRegistrar(novoRegistro: ServiceWorkerRegistration) {
  registro = novoRegistro;
  registro.addEventListener('updatefound', () => {
    if (novoRegistro.installing) observar(novoRegistro.installing);
  });

  // Reconciliação: o que já tinha acontecido antes de este módulo observar. Um registro só com
  // `active` não entra aqui de propósito — se a versão nova ativou durante a carga desta aba, não
  // há como saber (limitação aceita, PWA-D19/D22).
  if (registro.waiting && registro.active) {
    observar(registro.waiting);
    tornarPendente(registro.waiting);
  }
  if (registro.installing) observar(registro.installing);

  // O navegador só reconsulta o `sw.js` em navegação; aba aberta o dia todo nunca veria o deploy.
  // Offline o `update()` rejeita — a próxima volta tenta de novo. Sem `clearInterval`: o intervalo
  // vive o mesmo que a página.
  setInterval(() => {
    novoRegistro.update().catch(() => {});
  }, INTERVALO_CHECAGEM_MS);
}

export function registrarServiceWorker() {
  // Uma segunda chamada duplicaria o listener de `updatefound` e o intervalo de checagem.
  if (registroPedido || !('serviceWorker' in navigator)) return;
  registroPedido = true;
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base })
    .then(aoRegistrar)
    .catch(() => {});
}

/** Quem substituiu um `pendente` descartado, se já houver. */
function sucessorDe(descartado: ServiceWorker) {
  if (registro?.installing) return registro.installing;
  // Logo após o `redundant`, `registration.waiting` ainda pode apontar para o próprio descartado.
  const emEspera = registro?.waiting;
  return emEspera && emEspera !== descartado && emEspera.state === 'installed' ? emEspera : undefined;
}

/** Clique em "Atualizar". O que fazer depende de onde a versão pendente está. */
export function aplicarAtualizacao() {
  if (estado.aplicando || !pendente) return;

  switch (pendente.state) {
    case 'installed':
      abrirIntencao();
      pedirAtivacao(pendente);
      return;
    case 'activating': // outra aba já pediu
      abrirIntencao();
      return;
    case 'activated': // a versão nova já é a ativa
      recarregar();
      return;
    case 'redundant': {
      const sucessor = sucessorDe(pendente);
      if (!sucessor) {
        // Não há versão a aplicar e a aba segue compatível com a versão ativa.
        pendente = undefined;
        definir({ visivel: false, falhou: false });
        return;
      }
      // Sem reload direto: nesta janela quem está ativo ainda é a versão antiga.
      abrirIntencao();
      observar(sucessor);
      // Em espera, recebe o pedido agora; ainda instalando, recebe ao ser classificado.
      if (sucessor.state === 'installed') tornarPendente(sucessor);
    }
  }
}

/** "Agora não": esconde até a próxima mudança de estado. Não é um "nunca mais". */
export function dispensarAtualizacao() {
  definir({ visivel: false });
}

export function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function lerEstado() {
  return estado;
}

export function useEstadoAtualizacao() {
  return useSyncExternalStore(assinar, lerEstado);
}
