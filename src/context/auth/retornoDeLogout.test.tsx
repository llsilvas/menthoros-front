import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useContext } from 'react';
import { AuthProvider } from './AuthProvider';
import { AuthContext } from './authContext';
import { ehRetornoDeLogout, esquecerRetornoDeLogout, userManager } from './userManager';

/**
 * fix-logout-redirect-to-login (GAP-185): o Keycloak devolve o logout em `/?logout=1`. Com a marca,
 * o bootstrap vai direto ao login — sem a ida `prompt=none` ao provedor e sem cair na landing.
 */

function EstadoDeAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('EstadoDeAuth montado fora do AuthProvider');
  const { carregando, isAuthenticated } = auth;
  return <span>{carregando ? 'carregando' : isAuthenticated ? 'autenticado' : 'anonimo'}</span>;
}

async function montarEAguardarInicializacao({ strict = false } = {}) {
  const arvore = (
    <AuthProvider>
      <EstadoDeAuth />
    </AuthProvider>
  );
  render(strict ? <StrictMode>{arvore}</StrictMode> : arvore);
  await waitFor(() => expect(screen.getByText(/anonimo|autenticado/)).toBeInTheDocument());
}

function irPara(caminhoEQuery: string, hash = '') {
  window.history.replaceState({}, '', `${caminhoEQuery}${hash}`);
}

describe('ehRetornoDeLogout', () => {
  it.each([
    ['https://app.test/?logout=1', true],
    ['https://app.test/?logout=1&code=abc&state=xyz', true],
    ['https://app.test/', false],
    ['https://app.test/?logout=0', false],
    ['https://app.test/?code=abc&state=xyz', false],
    ['https://app.test/#/auth/login?logout=1', false],
  ])('%s → %s', (url, esperado) => {
    expect(ehRetornoDeLogout(url)).toBe(esperado);
  });
});

describe('bootstrap no retorno do logout', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.spyOn(userManager, 'getUser').mockResolvedValue(null);
    vi.spyOn(userManager, 'signinRedirect').mockResolvedValue(undefined);
    vi.spyOn(userManager, 'signinCallback').mockResolvedValue(undefined);
    for (const m of ['addUserLoaded', 'addUserUnloaded', 'addAccessTokenExpiring', 'addSilentRenewError'] as const) {
      vi.spyOn(userManager.events, m).mockImplementation(() => () => {});
    }
    for (const m of ['removeUserLoaded', 'removeUserUnloaded', 'removeAccessTokenExpiring', 'removeSilentRenewError'] as const) {
      vi.spyOn(userManager.events, m).mockImplementation(() => {});
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    esquecerRetornoDeLogout();
    irPara('/');
  });

  it('A3: vai ao login sem prompt=none, tira a marca da URL e fica anônimo', async () => {
    irPara('/?logout=1');

    await montarEAguardarInicializacao();

    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/auth/login');
    expect(screen.getByText('anonimo')).toBeInTheDocument();
  });

  // O main.tsx monta em StrictMode: o efeito do bootstrap roda duas vezes em dev, e a segunda já
  // encontra a URL limpa pela primeira.
  it('A3 em StrictMode: a segunda execução do bootstrap também não dispara prompt=none', async () => {
    irPara('/?logout=1');

    await montarEAguardarInicializacao({ strict: true });

    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/auth/login');
    expect(screen.getByText('anonimo')).toBeInTheDocument();
  });

  it('N3: com code e state junto da marca, não troca o código nem aplica sessão', async () => {
    irPara('/?logout=1&code=abc&state=xyz&session_state=s&iss=i');

    await montarEAguardarInicializacao();

    expect(userManager.signinCallback).not.toHaveBeenCalled();
    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/auth/login');
    expect(screen.getByText('anonimo')).toBeInTheDocument();
  });

  it('N5: offline, também vai ao login (a LoginPage mostra o card manual)', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    irPara('/?logout=1');

    await montarEAguardarInicializacao();

    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/auth/login');
  });

  it('N6: com convite pendente, limpa a marca mas não desvia para o login', async () => {
    irPara('/?logout=1', '#/cadastro?convite=tok-123');

    await montarEAguardarInicializacao();

    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/cadastro?convite=tok-123');
    expect(screen.getByText('anonimo')).toBeInTheDocument();
  });

  it('N1: sessionStorage lançando não impede a ida ao login', async () => {
    // O setup troca o sessionStorage por um objeto próprio: o spy vai na instância, não no protótipo.
    for (const m of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(sessionStorage, m).mockImplementation(() => {
        throw new Error('storage indisponível');
      });
    }
    irPara('/?logout=1');

    await montarEAguardarInicializacao();

    expect(userManager.signinRedirect).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/auth/login');
  });

  it('A4/N2: sem a marca (ex.: recarregar depois do retorno), a restauração segue com prompt=none', async () => {
    irPara('/', '#/auth/login');

    await montarEAguardarInicializacao();

    expect(userManager.signinRedirect).toHaveBeenCalledTimes(1);
    expect(userManager.signinRedirect).toHaveBeenCalledWith(expect.objectContaining({ prompt: 'none' }));
  });
});
