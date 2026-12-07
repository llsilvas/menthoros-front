import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import { registerSW } from 'virtual:pwa-register';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import { useAuth } from '../context/auth/useAuth';
import { dispensarAtualizacao, registrarServiceWorker } from './atualizacao';

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn() }));
vi.mock('../context/auth/useAuth');

const updateSW = vi.fn().mockResolvedValue(undefined);

function sessao(estado: { isAuthenticated: boolean; carregando: boolean }) {
  vi.mocked(useAuth).mockReturnValue(estado as ReturnType<typeof useAuth>);
}

/** Dispara o `onNeedRefresh` que o app registrou — o mesmo caminho do service worker em espera. */
function chegarVersaoNova() {
  act(() => vi.mocked(registerSW).mock.calls.at(-1)![0]!.onNeedRefresh!());
}

let router: ReturnType<typeof createHashRouter> | null = null;

function abrirEm(hash: string) {
  // replaceState não dispara hashchange: atribuir `location.hash` faria routers de testes
  // anteriores navegarem, e o jsdom quebra no AbortSignal do request de navegação.
  window.history.replaceState(null, '', hash);
  router = createHashRouter([
    { path: '/auth/login', element: <div>Tela de login</div> },
    { element: <ProtectedRoute />, children: [{ path: 'coach/inbox', element: <div>Caixa de entrada</div> }] },
  ]);
  render(<RouterProvider router={router} />);
}

function fechar() {
  cleanup();
  router?.dispose();
  router = null;
}

describe('AvisoNovaVersao', () => {
  beforeEach(() => {
    vi.mocked(registerSW).mockReset().mockReturnValue(updateSW);
    updateSW.mockClear();
    act(() => dispensarAtualizacao());
    registrarServiceWorker();
  });
  afterEach(fechar);

  it('aparece em rota autenticada quando há versão nova, e Atualizar aplica uma vez', async () => {
    sessao({ isAuthenticated: true, carregando: false });
    abrirEm('#/coach/inbox');
    expect(screen.queryByText('Nova versão disponível')).toBeNull();

    chegarVersaoNova();

    expect(await screen.findByText('Nova versão disponível')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(updateSW).toHaveBeenCalledTimes(1);
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('não aparece no login; aparece ao entrar na rota autenticada', async () => {
    sessao({ isAuthenticated: true, carregando: false });
    abrirEm('#/auth/login');
    chegarVersaoNova();
    expect(screen.getByText('Tela de login')).toBeInTheDocument();
    expect(screen.queryByText('Nova versão disponível')).toBeNull();

    // Remonta em vez de `router.navigate`: a navegação programática esbarra no mesmo AbortSignal
    // do jsdom. O que importa aqui é o estado sobreviver fora da árvore que estava montada.
    fechar();
    abrirEm('#/coach/inbox');

    expect(await screen.findByText('Nova versão disponível')).toBeInTheDocument();
  });

  it('não aparece enquanto a sessão está sendo verificada', () => {
    sessao({ isAuthenticated: false, carregando: true });
    abrirEm('#/coach/inbox');
    chegarVersaoNova();
    expect(screen.queryByText('Nova versão disponível')).toBeNull();
  });

  it('"Agora não" fecha e o aviso só volta com novo onNeedRefresh', async () => {
    sessao({ isAuthenticated: true, carregando: false });
    abrirEm('#/coach/inbox');
    chegarVersaoNova();

    await userEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
    await waitFor(() => expect(screen.queryByText('Nova versão disponível')).toBeNull());
    expect(updateSW).not.toHaveBeenCalled();

    chegarVersaoNova();
    expect(await screen.findByText('Nova versão disponível')).toBeInTheDocument();
  });
});
