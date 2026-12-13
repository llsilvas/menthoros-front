import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Dialog } from '@mui/material';
import { createHashRouter, RouterProvider } from 'react-router';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import { useAuth } from '../context/auth/useAuth';
import { aplicarAtualizacao, dispensarAtualizacao, type EstadoAtualizacao } from './atualizacao';

/**
 * O store é falso aqui: as transições do service worker estão em `atualizacao.test.ts`. Este
 * arquivo cobre o que a pessoa vê e onde o aviso é (ou não é) montado.
 */
const store = vi.hoisted(() => {
  const inicial = { visivel: false, aplicando: false, falhou: false };
  let estado = inicial;
  const ouvintes = new Set<() => void>();
  return {
    ler: () => estado,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => void ouvintes.delete(ouvinte);
    },
    definir(mudanca: Partial<typeof inicial>) {
      estado = { ...estado, ...mudanca };
      ouvintes.forEach((ouvinte) => ouvinte());
    },
    zerar() {
      estado = inicial;
    },
  };
});

vi.mock('./atualizacao', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useEstadoAtualizacao: () => useSyncExternalStore(store.assinar, store.ler),
    aplicarAtualizacao: vi.fn(),
    dispensarAtualizacao: vi.fn(() => store.definir({ visivel: false })),
  };
});
vi.mock('../context/auth/useAuth');

const TITULO = 'Nova versão disponível';
const MENSAGEM = 'Salve o que estiver fazendo. A atualização recarregará esta página.';
const FALHA = 'Não foi possível atualizar. Tente de novo.';

function sessao(estado: { isAuthenticated: boolean; carregando: boolean }) {
  vi.mocked(useAuth).mockReturnValue(estado as ReturnType<typeof useAuth>);
}

function marcar(mudanca: Partial<EstadoAtualizacao>) {
  act(() => store.definir(mudanca));
}

function TelaComDialogo() {
  const [aberto, setAberto] = useState(true);
  return (
    <>
      <div>Caixa de entrada</div>
      <Dialog open={aberto} onClose={() => setAberto(false)}>
        <Button>Primeiro</Button>
        <Button onClick={() => setAberto(false)}>Fechar diálogo</Button>
      </Dialog>
    </>
  );
}

let router: ReturnType<typeof createHashRouter> | null = null;

function abrirEm(url: string, telaAutenticada = <div>Caixa de entrada</div>) {
  // replaceState não dispara hashchange: atribuir `location.hash` faria routers de testes
  // anteriores navegarem, e o jsdom quebra no AbortSignal do request de navegação.
  window.history.replaceState(null, '', url);
  router = createHashRouter([
    { path: '/', element: <div>Raiz pública</div> },
    { path: '/auth/login', element: <div>Tela de login</div> },
    { element: <ProtectedRoute />, children: [{ path: 'coach/inbox', element: telaAutenticada }] },
  ]);
  render(<RouterProvider router={router} />);
}

function fechar() {
  cleanup();
  router?.dispose();
  router = null;
}

const botao = (nome: string) => screen.getByRole('button', { name: nome });

function semControleDeReload() {
  expect(screen.queryByText(TITULO)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Atualizar' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Recarregar a página' })).toBeNull();
}

describe('AvisoNovaVersao', () => {
  beforeEach(() => {
    store.zerar();
    vi.mocked(aplicarAtualizacao).mockClear();
    vi.mocked(dispensarAtualizacao).mockClear();
    sessao({ isAuthenticated: true, carregando: false });
  });
  afterEach(() => {
    fechar();
    window.history.replaceState(null, '', '/');
  });

  it('mostra título, mensagem e as ações na ordem "Agora não", "Atualizar", como status', async () => {
    abrirEm('#/coach/inbox');
    expect(screen.queryByText(TITULO)).toBeNull();

    marcar({ visivel: true });

    const aviso = await screen.findByRole('status');
    expect(within(aviso).getByText(TITULO)).toBeInTheDocument();
    expect(within(aviso).getByText(MENSAGEM)).toBeInTheDocument();
    expect(within(aviso).getAllByRole('button').map((b) => b.textContent)).toEqual(['Agora não', 'Atualizar']);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('"Atualizar" aplica uma vez e "Agora não" dispensa', async () => {
    abrirEm('#/coach/inbox');
    marcar({ visivel: true });

    await userEvent.click(await screen.findByRole('button', { name: 'Atualizar' }));
    expect(aplicarAtualizacao).toHaveBeenCalledTimes(1);

    await userEvent.click(botao('Agora não'));
    expect(dispensarAtualizacao).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText(TITULO)).toBeNull());
  });

  it('dispensado, reaparece quando o store volta a marcar visível', async () => {
    abrirEm('#/coach/inbox');
    marcar({ visivel: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
    await waitFor(() => expect(screen.queryByText(TITULO)).toBeNull());

    marcar({ visivel: true });
    expect(await screen.findByText(TITULO)).toBeInTheDocument();
  });

  it('durante a aplicação os dois botões ficam desabilitados e a mensagem diz que está atualizando', async () => {
    abrirEm('#/coach/inbox');
    marcar({ visivel: true, aplicando: true });

    expect(await screen.findByRole('button', { name: 'Atualizar' })).toBeDisabled();
    expect(botao('Agora não')).toBeDisabled();
    expect(within(screen.getByRole('status')).getByText('Atualizando…')).toBeInTheDocument();
    expect(screen.queryByText(MENSAGEM)).toBeNull();
  });

  it('em falha mostra o texto de falha, com os dois botões habilitados', async () => {
    abrirEm('#/coach/inbox');
    marcar({ visivel: true, falhou: true });

    expect(await screen.findByText(FALHA)).toBeInTheDocument();
    expect(screen.queryByText(MENSAGEM)).toBeNull();
    expect(botao('Agora não')).toBeEnabled();
    expect(botao('Atualizar')).toBeEnabled();
  });

  it('não aparece no login; aparece ao entrar na rota autenticada', async () => {
    abrirEm('#/auth/login');
    marcar({ visivel: true });
    expect(screen.getByText('Tela de login')).toBeInTheDocument();
    semControleDeReload();

    // Remonta em vez de `router.navigate`: a navegação programática esbarra no mesmo AbortSignal
    // do jsdom. O que importa aqui é o estado sobreviver fora da árvore que estava montada.
    fechar();
    abrirEm('#/coach/inbox');

    expect(await screen.findByText(TITULO)).toBeInTheDocument();
  });

  it('não aparece no callback OIDC (raiz com ?code=)', () => {
    abrirEm('/?code=codigo-de-teste&state=abc');
    marcar({ visivel: true });
    expect(screen.getByText('Raiz pública')).toBeInTheDocument();
    semControleDeReload();
  });

  it('com a sessão em verificação não há aviso, rota filha nem controle de reload (critério 11a)', () => {
    sessao({ isAuthenticated: false, carregando: true });
    abrirEm('#/coach/inbox');
    marcar({ visivel: true });

    expect(screen.queryByText('Caixa de entrada')).toBeNull();
    semControleDeReload();
  });

  it('não toma o foco ao aparecer, e os dois botões recebem foco por Tab', async () => {
    abrirEm('#/coach/inbox');
    marcar({ visivel: true });
    await screen.findByText(TITULO);
    expect(document.body).toHaveFocus();

    await userEvent.tab();
    expect(botao('Agora não')).toHaveFocus();
    await userEvent.tab();
    expect(botao('Atualizar')).toHaveFocus();
  });

  it('com um diálogo modal aberto o Tab não sai dele; fechado, os botões do aviso voltam a receber foco', async () => {
    abrirEm('#/coach/inbox', <TelaComDialogo />);
    marcar({ visivel: true });
    await screen.findByText(TITULO);
    const dialogo = screen.getByRole('dialog');

    for (let i = 0; i < 6; i += 1) {
      await userEvent.tab();
      expect(dialogo.contains(document.activeElement)).toBe(true);
    }

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Fechar diálogo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const focados = new Set<string | null>();
    for (let i = 0; i < 4; i += 1) {
      await userEvent.tab();
      focados.add(document.activeElement?.textContent ?? null);
    }
    expect(focados).toContain('Agora não');
    expect(focados).toContain('Atualizar');
  });
});
