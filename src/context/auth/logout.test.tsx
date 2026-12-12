import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, act, screen } from '@testing-library/react';
import { HashRouter, Route, Routes } from 'react-router';
import type { User } from 'oidc-client-ts';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './useAuth';
import { userManager } from './userManager';
import { getAccessTokenSync } from './session';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import LoginPage from '../../pages/auth/LoginPage';
import type { AuthContextData } from './authContext';

vi.mock('../../pwa/AvisoNovaVersao', () => ({ AvisoNovaVersao: () => null }));

/**
 * Logout iniciado pelo app (`fix-logout-silent-reauth`).
 *
 * O defeito: o estado caía para anônimo **antes** de o `signoutRedirect` navegar — pela chamada
 * explícita e pelo `userUnloaded` que a biblioteca emite ao remover o usuário. O guard levava ao
 * login, a `LoginPage` disparava `signinRedirect`, e os dois redirects competiam. Se o login vencia,
 * o `end_session` nunca chegava ao Keycloak e o usuário continuava dentro.
 *
 * `HashRouter` declarativo, não `createHashRouter`: a navegação do data router monta um `Request`
 * com o `AbortSignal` do jsdom, que o `fetch` do Node recusa — o `<Navigate>` do guard nunca
 * completaria e a `LoginPage` não montaria. Qual redirect vence no navegador é o E2E
 * `tests/e2e/auth/logout.spec.ts`.
 */

const usuarioFalso = (token: string) =>
  ({ access_token: token, expired: false, profile: {} }) as unknown as User;

const handlers: {
  descarregado?: () => void;
  carregado?: (u: User) => void;
  erroDeRenovacao?: (e: unknown) => void;
} = {};

let auth: AuthContextData;

function Sonda() {
  auth = useAuth();
  return <div>area protegida</div>;
}

function montar() {
  render(
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/auth/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Sonda />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>,
  );
}

/** Simula a biblioteca: remove o usuário (emitindo `userUnloaded`) antes de navegar. */
function signoutQueRemoveUsuario(desfecho: Promise<void>) {
  vi.spyOn(userManager, 'signoutRedirect').mockImplementation(() => {
    handlers.descarregado?.();
    return desfecho;
  });
}

async function autenticado() {
  montar();
  await waitFor(() => expect(auth?.isAuthenticated).toBe(true));
}

describe('logout iniciado pelo app', () => {
  beforeEach(() => {
    window.location.hash = '#/';
    sessionStorage.clear();
    handlers.descarregado = undefined;
    handlers.carregado = undefined;
    handlers.erroDeRenovacao = undefined;

    vi.spyOn(userManager, 'getUser').mockResolvedValue(usuarioFalso('token-inicial'));
    vi.spyOn(userManager, 'signinRedirect').mockResolvedValue(undefined);

    vi.spyOn(userManager.events, 'addUserUnloaded').mockImplementation((cb) => {
      handlers.descarregado = cb as () => void;
      return () => {};
    });
    vi.spyOn(userManager.events, 'addUserLoaded').mockImplementation((cb) => {
      handlers.carregado = cb as (u: User) => void;
      return () => {};
    });
    vi.spyOn(userManager.events, 'addSilentRenewError').mockImplementation((cb) => {
      handlers.erroDeRenovacao = cb as (e: unknown) => void;
      return () => {};
    });
    vi.spyOn(userManager.events, 'addAccessTokenExpiring').mockImplementation(() => () => {});
    vi.spyOn(userManager.events, 'removeUserUnloaded').mockImplementation(() => {});
    vi.spyOn(userManager.events, 'removeUserLoaded').mockImplementation(() => {});
    vi.spyOn(userManager.events, 'removeSilentRenewError').mockImplementation(() => {});
    vi.spyOn(userManager.events, 'removeAccessTokenExpiring').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('A1 — não dispara login enquanto o logout navega ao provedor', async () => {
    await autenticado();
    signoutQueRemoveUsuario(new Promise<void>(() => {}));

    act(() => void auth.logout());
    await new Promise((r) => setTimeout(r, 50));

    expect(userManager.signoutRedirect).toHaveBeenCalledTimes(1);
    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(screen.getByText('area protegida')).toBeInTheDocument();
  });

  it('A2 — eventos da biblioteca durante o logout não mudam estado nem repõem o token', async () => {
    await autenticado();
    signoutQueRemoveUsuario(new Promise<void>(() => {}));

    act(() => void auth.logout());
    act(() => {
      handlers.carregado?.(usuarioFalso('token-renovado'));
      handlers.erroDeRenovacao?.(new Error('refresh expirado'));
      handlers.descarregado?.();
    });

    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText('area protegida')).toBeInTheDocument();
    expect(getAccessTokenSync()).toBe('');
  });

  it('A3 — fora do logout, userUnloaded leva a anônimo como antes', async () => {
    await autenticado();

    act(() => handlers.descarregado?.());

    await waitFor(() => expect(screen.queryByText('area protegida')).toBeNull());
    await waitFor(() => expect(userManager.signinRedirect).toHaveBeenCalled());
  });

  it('A4 — falha com usuário armazenado: rejeita, segue autenticado com o token de volta', async () => {
    await autenticado();
    signoutQueRemoveUsuario(Promise.reject(new Error('rede')));

    await act(async () => {
      await expect(auth.logout()).rejects.toThrow('rede');
    });

    expect(screen.getByText('area protegida')).toBeInTheDocument();
    expect(getAccessTokenSync()).toBe('token-inicial');

    act(() => handlers.descarregado?.());
    await waitFor(() => expect(screen.queryByText('area protegida')).toBeNull());
  });

  it('A4b — falha depois de a biblioteca remover o usuário: rejeita e cai para anônimo', async () => {
    await autenticado();
    vi.mocked(userManager.getUser).mockResolvedValue(null);
    signoutQueRemoveUsuario(Promise.reject(new Error('rede')));

    await act(async () => {
      await expect(auth.logout()).rejects.toThrow('rede');
    });

    await waitFor(() => expect(screen.queryByText('area protegida')).toBeNull());
    expect(getAccessTokenSync()).toBe('');
  });

  it('A4c — retorno pelo histórico (BFCache) resolve o logout: estado reconstruído', async () => {
    await autenticado();
    vi.mocked(userManager.getUser).mockResolvedValue(null);
    signoutQueRemoveUsuario(Promise.resolve());

    await act(async () => {
      await auth.logout();
    });

    await waitFor(() => expect(screen.queryByText('area protegida')).toBeNull());

    act(() => handlers.carregado?.(usuarioFalso('token-novo')));
    expect(getAccessTokenSync()).toBe('token-novo');
  });

  it('falha ao reler o usuário não mascara o erro do logout e cai para anônimo', async () => {
    await autenticado();
    vi.mocked(userManager.getUser).mockRejectedValue(new Error('storage'));
    signoutQueRemoveUsuario(Promise.reject(new Error('rede')));

    await act(async () => {
      await expect(auth.logout()).rejects.toThrow('rede');
    });

    await waitFor(() => expect(screen.queryByText('area protegida')).toBeNull());
  });

  it('segundo clique com o logout em curso não dispara outro signoutRedirect', async () => {
    await autenticado();
    signoutQueRemoveUsuario(new Promise<void>(() => {}));

    act(() => {
      void auth.logout();
      void auth.logout();
    });

    expect(userManager.signoutRedirect).toHaveBeenCalledTimes(1);
  });
});
