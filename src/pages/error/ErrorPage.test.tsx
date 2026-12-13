import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, UNSAFE_ErrorResponseImpl } from 'react-router';
import { ErrorPage } from './ErrorPage';
import fonteDaErrorPage from './ErrorPage.tsx?raw';

function renderRota(initialPath: string) {
  const router = createMemoryRouter(
    [
      { path: '/coach/inbox', element: <div>inbox</div> },
      { path: '/coach/quebra', element: <QuebraDeRender />, errorElement: <ErrorPage /> },
      { path: '/coach/sumiu', element: <Rota404 />, errorElement: <ErrorPage /> },
      { path: '*', element: <ErrorPage kind="not-found" /> },
    ],
    { initialEntries: [initialPath] },
  );
  return render(<RouterProvider router={router} />);
}

function QuebraDeRender(): never {
  throw new Error('falha proposital de render');
}

/** O mesmo erro que um loader produz ao responder 404, lançado no render: o loader não roda no jsdom. */
function Rota404(): never {
  throw new UNSAFE_ErrorResponseImpl(404, 'Not Found', null);
}

describe('ErrorPage', () => {
  it('rota inexistente (catch-all) mostra mensagem de página não encontrada', () => {
    renderRota('/coach/rota-que-nao-existe');

    expect(screen.getByText(/página não encontrada/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar ao inbox/i })).toHaveAttribute('href', '/coach/inbox');
  });

  it('erro de render (errorElement) mostra mensagem genérica, não a tela default do React Router', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderRota('/coach/quebra');

    expect(screen.getByText(/algo deu errado/i)).toBeInTheDocument();
    expect(screen.queryByText(/unexpected application error/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar ao inbox/i })).toBeInTheDocument();

    spy.mockRestore();
  });

  describe('recuperação por reload (add-pwa-update-notice)', () => {
    const reload = vi.fn();
    const localOriginal = window.location;

    beforeEach(() => {
      reload.mockClear();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      Object.defineProperty(window, 'location', { configurable: true, value: { ...localOriginal, reload } });
    });
    afterEach(() => {
      vi.restoreAllMocks();
      Object.defineProperty(window, 'location', { configurable: true, value: localOriginal });
    });

    it('erro de render oferece "Recarregar a página", diz que o salvo continua salvo e recarrega uma vez por clique', async () => {
      const { rerender } = renderRota('/coach/quebra');

      expect(screen.getByText(/o que você já salvou continua salvo/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /voltar ao inbox/i })).toBeInTheDocument();
      // Sem ciclo de erro e reload: montar e remontar a tela nunca recarrega sozinho.
      rerender(<></>);
      renderRota('/coach/quebra');
      expect(reload).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: 'Recarregar a página' }));
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('rota inexistente pelo catch-all não oferece reload', () => {
      renderRota('/coach/rota-que-nao-existe');

      expect(screen.queryByRole('button', { name: 'Recarregar a página' })).toBeNull();
      expect(screen.getByRole('link', { name: /voltar ao inbox/i })).toBeInTheDocument();
    });

    it('erro 404 de rota não oferece reload', () => {
      renderRota('/coach/sumiu');

      expect(screen.getByText(/página não encontrada/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Recarregar a página' })).toBeNull();
      expect(screen.getByRole('link', { name: /voltar ao inbox/i })).toBeInTheDocument();
      expect(reload).not.toHaveBeenCalled();
    });

    it('não depende do módulo de atualização do PWA', () => {
      expect(fonteDaErrorPage).not.toMatch(/from ['"][^'"]*pwa/i);
    });
  });
});
