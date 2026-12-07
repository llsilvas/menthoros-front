import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

const INTERVALO_CHECAGEM_MS = 60 * 60 * 1000;

// Estado de módulo, não de React: o `onNeedRefresh` pode disparar antes de qualquer rota
// autenticada montar (login, callback OIDC), e o aviso precisa encontrá-lo ao chegar.
let versaoNova = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;
const ouvintes = new Set<() => void>();

function definir(valor: boolean) {
  if (versaoNova === valor) return;
  versaoNova = valor;
  ouvintes.forEach((ouvinte) => ouvinte());
}

export function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function haVersaoNova() {
  return versaoNova;
}

export function registrarServiceWorker() {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => definir(true),
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      // O navegador só reconsulta o `sw.js` em navegação; aba aberta o dia todo nunca veria o
      // deploy. Offline o `update()` rejeita — a próxima volta tenta de novo. Sem `clearInterval`:
      // o intervalo vive o mesmo que a página.
      setInterval(() => {
        registration.update().catch(() => {});
      }, INTERVALO_CHECAGEM_MS);
    },
  });
}

/** Ativa o service worker em espera e recarrega. Só por clique: reload automático quebraria o PKCE. */
export function aplicarAtualizacao() {
  updateSW?.(true).catch(() => {});
}

export function dispensarAtualizacao() {
  definir(false);
}

export function useVersaoNova() {
  return useSyncExternalStore(assinar, haVersaoNova);
}
