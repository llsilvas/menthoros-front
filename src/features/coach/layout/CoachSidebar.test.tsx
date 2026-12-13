import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoachSidebar from './CoachSidebar';
import { simularLarguraDaTela } from '../../../test/matchMedia';

/*
  A logo é buscada com o token e servida como `blob:` — a rota exige JWT e `<img src>` não envia
  `Authorization`. Aqui o hook é mockado: o que este teste cobre é a decisão de exibir logo ou
  fallback; a busca autenticada e o cache-bust têm teste próprio em `useLogoAssessoria.test.ts`.
*/
vi.mock('../../../hooks/useLogoAssessoria', () => ({
  useLogoAssessoria: (rota: string | null | undefined) => (rota ? 'blob:logo-de-teste' : null),
}));

// O `LogoutButton` da sidebar consome o AuthProvider; este teste é sobre a logo, não sobre sessão.
vi.mock('../../../shared/components/LogoutButton', () => ({
  LogoutButton: () => <button type="button">sair</button>,
}));

const COACH = { id: 'c1', name: 'Coach Teste' };

function montar(tenant: Partial<{ id: string; name: string; athleteCount: number; logoUrl: string | null; version: number }> = {}) {
  render(
    <CoachSidebar
      activeRoute="/coach/inbox"
      coach={COACH}
      currentTenant={{ id: 't1', name: 'Corridas Serra', athleteCount: 4, ...tenant }}
      onNavigate={vi.fn()}
    />,
  );
}

describe('CoachSidebar — logo da assessoria', () => {
  /**
   * O bug que a change corrige: o upload funcionava, o logo persistia, e a shell continuava
   * mostrando iniciais e a marca Menthoros — porque nem o `me` expunha o logo nem a sidebar o lia.
   */
  it('com logo, exibe a imagem da assessoria', () => {
    montar({ logoUrl: '/api/v1/assessorias/me/logo', version: 3 });

    const logos = screen.getAllByAltText(/corridas serra/i);
    expect(logos.length).toBeGreaterThan(0);
  });

  /** O `src` é um object URL, não a rota: apontar direto para ela resultaria em 403. */
  it('a imagem usa o object URL produzido pela busca autenticada', () => {
    montar({ logoUrl: '/api/v1/assessorias/me/logo', version: 3 });

    const logo = screen.getAllByAltText(/corridas serra/i)[0];
    expect(logo.getAttribute('src')).toBe('blob:logo-de-teste');
    expect(logo.getAttribute('src')).not.toContain('/api/v1/');
  });

  it('sem logo, mantém as iniciais do tenant', () => {
    montar({ logoUrl: null });

    expect(screen.getByText('CO')).toBeInTheDocument();
    expect(screen.queryByAltText(/corridas serra/i)).not.toBeInTheDocument();
  });

  it('sem logo, o header mantém a marca Menthoros', () => {
    montar({ logoUrl: null });

    expect(screen.getByAltText(/menthoros/i)).toBeInTheDocument();
  });

  /**
   * White-label: quem atende o atleta é a assessoria. Com logo, ela ocupa o lugar da marca do
   * produto no header — e volta para a marca se não houver logo ou se a imagem falhar.
   */
  it('com logo, o header exibe a marca da assessoria no lugar da Menthoros', () => {
    montar({ logoUrl: '/api/v1/assessorias/me/logo', version: 2 });

    expect(screen.queryByAltText(/menthoros/i)).not.toBeInTheDocument();
    expect(screen.getAllByAltText(/corridas serra/i).length).toBeGreaterThanOrEqual(2);
  });
});

/**
 * fix-coach-sidebar-tenant-duplicate (GAP-187): o rodapé mostrava dois nomes sem dizer qual é qual —
 * e, para o coach cujo nome coincide com o da assessoria, a mesma string duas vezes. Decisão D1:
 * rotular sempre, sem suprimir nada.
 */
describe('CoachSidebar — rodapé identifica treinador e assessoria', () => {
  function montarRodape(coachName: string, tenantName: string, extra: Partial<Parameters<typeof CoachSidebar>[0]> = {}) {
    simularLarguraDaTela(1440);
    return render(
      <CoachSidebar
        activeRoute="/coach/inbox"
        coach={{ id: 'c1', name: coachName }}
        currentTenant={{ id: 't1', name: tenantName, athleteCount: 4 }}
        onNavigate={vi.fn()}
        {...extra}
      />,
    );
  }

  const blocoTreinador = () => screen.getByTestId('rodape-treinador');
  const gatilhoAssessoria = () => screen.getByTestId('seletor-assessoria');

  it('A1/A2: nomes diferentes, cada um sob o seu rótulo', () => {
    montarRodape('Ana Souza', 'Assessoria Pace');

    expect(within(blocoTreinador()).getByText('Treinador')).toBeInTheDocument();
    expect(within(blocoTreinador()).getByText('Ana Souza')).toBeInTheDocument();
    expect(within(gatilhoAssessoria()).getByText('Assessoria')).toBeInTheDocument();
    expect(within(gatilhoAssessoria()).getByText('Assessoria Pace')).toBeInTheDocument();
  });

  it('A1: nomes iguais aparecem duas vezes, uma sob cada rótulo', () => {
    montarRodape('Menthoros Run', 'Menthoros Run');

    expect(within(blocoTreinador()).getByText('Menthoros Run')).toBeInTheDocument();
    expect(within(gatilhoAssessoria()).getByText('Menthoros Run')).toBeInTheDocument();
    expect(within(blocoTreinador()).getByText('Treinador')).toBeInTheDocument();
    expect(within(gatilhoAssessoria()).getByText('Assessoria')).toBeInTheDocument();
  });

  // Para leitor de tela o rótulo precisa estar ligado ao nome, não só acima dele na ordem visual.
  it('A1 acessível: cada nome fica num grupo nomeado pelo seu rótulo', () => {
    montarRodape('Menthoros Run', 'Menthoros Run');

    expect(within(screen.getByRole('group', { name: 'Treinador' })).getByText('Menthoros Run')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Assessoria' })).getByText('Menthoros Run')).toBeInTheDocument();
  });

  it('N1: assessoria sem nome mostra "—" sob o rótulo', () => {
    montarRodape('Ana Souza', '');

    expect(within(gatilhoAssessoria()).getByText('Assessoria')).toBeInTheDocument();
    expect(within(gatilhoAssessoria()).getByText('—')).toBeInTheDocument();
  });

  it('N2: coach sem nome mostra "—" sob o rótulo', () => {
    montarRodape('', 'Assessoria Pace');

    expect(within(blocoTreinador()).getByText('Treinador')).toBeInTheDocument();
    expect(within(blocoTreinador()).getByText('—')).toBeInTheDocument();
  });

  it('N5: colapsada, nenhum rótulo', () => {
    localStorage.setItem('coach-sidebar-collapsed', 'true');
    montarRodape('Ana Souza', 'Assessoria Pace');

    expect(screen.queryByText('Treinador')).not.toBeInTheDocument();
    expect(screen.queryByText('Assessoria')).not.toBeInTheDocument();
  });

  it('A3/N4/A4: seletor com opções troca por callback, acompanha o tenant e Sair segue por último', async () => {
    const onTenantSwitch = vi.fn();
    const outro = { id: 't2', name: 'Outra Assessoria', athleteCount: 2 };
    const props = {
      availableTenants: [{ id: 't1', name: 'Menthoros Run', athleteCount: 4 }, outro],
      onTenantSwitch,
    };
    const { rerender } = montarRodape('Menthoros Run', 'Menthoros Run', props);

    await userEvent.click(within(gatilhoAssessoria()).getByText('Menthoros Run'));
    await userEvent.click(screen.getByRole('menuitem', { name: /outra assessoria/i }));
    expect(onTenantSwitch).toHaveBeenCalledWith('t2');

    rerender(
      <CoachSidebar
        activeRoute="/coach/inbox"
        coach={{ id: 'c1', name: 'Menthoros Run' }}
        currentTenant={outro}
        onNavigate={vi.fn()}
        {...props}
      />,
    );
    expect(within(gatilhoAssessoria()).getByText('Outra Assessoria')).toBeInTheDocument();

    const botoes = screen.getAllByRole('button');
    expect(botoes.at(-1)).toHaveTextContent('sair');
  });
});
