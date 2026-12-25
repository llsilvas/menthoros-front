import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as reactRouter from 'react-router';
import { MemoryRouter } from 'react-router';
import CoachAthletesPage from './CoachAthletesPage';
import type { CoachLayoutOutletContext } from '../layout/CoachLayout';
import { useCoachRoster } from '../../../hooks/useCoachRoster';
import { AtletasService } from '../../../api/services/AtletasService';
import { ApiError } from '../../../api/core/ApiError';
import type { CoachAtletaResumo } from '../../../types/Coach';
import { simularLarguraDaTela } from '../../../test/matchMedia';

vi.mock('../../../hooks/useCoachRoster');
vi.mock('../../../api/services/AtletasService');

// A página lê o contexto do CoachLayout (refetch das revisões); fora do Outlet ele seria undefined.
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useOutletContext: vi.fn() };
});

// @mui/x-data-grid importa um .css que o vitest não resolve (por isso o projeto não testa DataGrid).
// Stub que renderiza headers e, para a coluna `actions`, executa o `getActions` real desta página —
// assim testamos o disparo do menu sem virtualização nem CSS.
vi.mock('@mui/x-data-grid', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  GridActionsCellItem: ({ label, onClick }: any) => <button onClick={onClick}>{label}</button>,
  // Respeita `columnVisibilityModel` como a grade real: coluna com `false` não renderiza header.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  DataGrid: ({ rows, columns, columnVisibilityModel }: any) => (
    <div>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {columns.filter((c: any) => columnVisibilityModel?.[c.field] !== false).map((c: any) => <span key={c.field}>{c.headerName}</span>)}
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {rows.map((row: any) => (
        <div key={row.id} data-testid={`row-${row.id}`}>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {columns.filter((c: any) => c.type === 'actions').flatMap((c: any) => c.getActions({ row }))}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {columns.filter((c: any) => c.renderCell && c.type !== 'actions').map((c: any) => (
            <div key={c.field} data-testid={`cell-${c.field}-${row.id}`}>{c.renderCell({ row })}</div>
          ))}
        </div>
      ))}
    </div>
  ),
}));

// Dialogs legados reusados as-is — stub para isolar a página do fetch/serviços deles.
vi.mock('../../../components/features/planos/planosDialog', () => ({
  default: ({ open, onPlanoGerado }: { open: boolean; onPlanoGerado?: () => void }) =>
    open ? <button onClick={onPlanoGerado}>stub-planos</button> : null,
}));
vi.mock('../../../components/features/projecao/GerarProjecaoDialog', () => ({
  default: ({ open }: { open: boolean }) => (open ? <div>stub-projecao</div> : null),
}));
vi.mock('../../../components/features/strava/SyncStravaButton', () => ({
  default: () => <div>stub-strava</div>,
}));
vi.mock('../../../components/features/atleta/AtletaDialog', () => ({
  // distingue criar (sem atleta) de editar (com atleta) pelo texto renderizado
  default: ({ open, atleta, onSave }: { open: boolean; atleta?: { id: string }; onSave: (d: object) => Promise<void> }) =>
    open ? (
      <div>
        stub-atleta-dialog {atleta ? 'edit' : 'new'}
        {/* o dialog real devolve só o que o form tem; o merge com o atleta carregado é da página */}
        <button onClick={() => onSave({ objetivo: 'Meia maratona' })}>stub-salvar</button>
      </div>
    ) : null,
}));
vi.mock('../components/AthleteZonesDialogHost', () => ({
  AthleteZonesDialogHost: ({ open, nomeAtleta, onSalvo }: { open: boolean; nomeAtleta?: string; onSalvo?: () => void }) =>
    open ? <button onClick={onSalvo}>stub-zonas {nomeAtleta}</button> : null,
}));
vi.mock('../../../shared/components/ConfirmDialog', () => ({
  ConfirmDialog: ({ open, onConfirm }: { open: boolean; onConfirm: () => void }) =>
    open ? <button onClick={onConfirm}>stub-confirm</button> : null,
}));
vi.mock('../../../components/features/planos/BatchPlanDialog', () => ({
  BatchPlanDialog: ({ open, onConcluido }: { open: boolean; onConcluido?: () => void }) =>
    open ? <button onClick={onConcluido}>stub-batch</button> : null,
}));

const reviewFetchPendentes = vi.fn().mockResolvedValue(undefined);


const ROSTER: CoachAtletaResumo[] = [
  { atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32, ctl: 50, atl: 48, tsb: 2, fase: 'BASE', lastActivity: '2026-06-24', hasPendingSuggestion: false },
];

describe('CoachAthletesPage — ações por atleta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reactRouter.useOutletContext).mockReturnValue({
      reviewFetchPendentes,
    } satisfies Partial<CoachLayoutOutletContext> as unknown as CoachLayoutOutletContext);
    vi.mocked(useCoachRoster).mockReturnValue({
      roster: ROSTER,
      loading: false,
      error: null,
      fetchRoster: vi.fn().mockResolvedValue(undefined),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValue({ id: 'a1', nome: 'Ana Silva' } as any);
    vi.mocked(AtletasService.deletarAtleta).mockResolvedValue(undefined);
  });

  function renderPage() {
    return render(
      <MemoryRouter initialEntries={['/coach/athletes']}>
        <CoachAthletesPage />
      </MemoryRouter>,
    );
  }

  /** Mesmo padrão da faixa de KPIs do Inbox: célula com rótulo, valor e a base do número. */
  it('KPIs do topo na faixa do Inbox, com ícone e linha de apoio', () => {
    renderPage();
    const atletas = within(screen.getByTestId('roster-kpi-total'));
    expect(atletas.getByText('Atletas')).toBeInTheDocument();
    expect(atletas.getByText('1')).toBeInTheDocument();
    expect(atletas.getByTestId('kpi-icon')).toBeInTheDocument();
    for (const key of ['atRisk', 'inTaper', 'noActivity']) expect(screen.getByTestId(`roster-kpi-${key}`)).toBeInTheDocument();
  });

  it('expõe a coluna de Ações e os itens do menu por atleta', () => {
    renderPage();
    expect(screen.getByText('Ações')).toBeInTheDocument();
    expect(screen.getByText('Plano')).toBeInTheDocument();
    expect(screen.getByText('Sincronizar Strava')).toBeInTheDocument();
    expect(screen.getByText('Projeção de prova')).toBeInTheDocument();
  });

  it('"Zonas" abre o cadastro de zonas do atleta e salvar avisa o coach', async () => {
    renderPage();
    expect(screen.queryByText(/stub-zonas/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Zonas' }));
    await userEvent.click(await screen.findByText('stub-zonas Ana Silva'));

    expect(await screen.findByText('Zonas de Ana Silva atualizadas.')).toBeInTheDocument();
  });

  it('nenhum dialog aparece antes de interação', () => {
    renderPage();
    expect(screen.queryByText('stub-planos')).not.toBeInTheDocument();
    expect(screen.queryByText('stub-projecao')).not.toBeInTheDocument();
  });

  it('clicar "Plano" abre o dialog de planos do atleta', () => {
    renderPage();
    fireEvent.click(screen.getByText('Plano'));
    expect(screen.getByText('stub-planos')).toBeInTheDocument();
  });

  // O badge "Revisão de planos" da sidebar vive no CoachLayout e só era recarregado por aprovar/
  // rejeitar. Gerar um plano cria um item AGUARDANDO_REVISAO que o shell não enxergava sem reload.
  it('gerar plano pelo dialog recarrega as revisões pendentes do layout', () => {
    renderPage();
    fireEvent.click(screen.getByText('Plano'));
    fireEvent.click(screen.getByText('stub-planos'));
    expect(reviewFetchPendentes).toHaveBeenCalledTimes(1);
  });

  it('clicar "Projeção de prova" abre o dialog de projeção', () => {
    renderPage();
    fireEvent.click(screen.getByText('Projeção de prova'));
    expect(screen.getByText('stub-projecao')).toBeInTheDocument();
  });

  it('clicar "Sincronizar Strava" abre o dialog com o botão de sync', () => {
    renderPage();
    fireEvent.click(screen.getByText('Sincronizar Strava'));
    expect(screen.getByText('stub-strava')).toBeInTheDocument();
  });

  it('"Adicionar" abre o dialog de novo atleta (sem dados)', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/i }));
    expect(screen.getByText(/stub-atleta-dialog\s+new/)).toBeInTheDocument();
  });

  it('"Editar" busca o atleta completo e abre o dialog preenchido', async () => {
    renderPage();
    fireEvent.click(screen.getByText('Editar'));
    expect(await screen.findByText(/stub-atleta-dialog\s+edit/)).toBeInTheDocument();
    expect(AtletasService.buscarAtletaPorId).toHaveBeenCalledWith('a1');
  });

  it('salvar a edição leva a data de nascimento original no PUT, sem ela ter sido digitada', async () => {
    vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValueOnce(
      { id: 'a1', nome: 'Ana Silva', dataNascimento: '1993-05-15', objetivo: 'Correr 10K' } as never,
    );
    vi.mocked(AtletasService.atualizarAtleta).mockResolvedValue(undefined as never);
    renderPage();

    fireEvent.click(screen.getByText('Editar'));
    fireEvent.click(await screen.findByText('stub-salvar'));

    await waitFor(() =>
      expect(AtletasService.atualizarAtleta).toHaveBeenCalledWith(
        'a1',
        expect.objectContaining({ dataNascimento: '1993-05-15', objetivo: 'Meia maratona' }),
      ),
    );
  });

  it('"Excluir" pede confirmação e chama deletarAtleta ao confirmar', async () => {
    renderPage();
    fireEvent.click(screen.getByText('Excluir'));
    const confirmar = screen.getByText('stub-confirm');
    fireEvent.click(confirmar);
    await waitFor(() => expect(AtletasService.deletarAtleta).toHaveBeenCalledWith('a1'));
  });

  it('falha na exclusão exibe feedback de erro', async () => {
    vi.mocked(AtletasService.deletarAtleta).mockRejectedValueOnce(new Error('boom'));
    renderPage();
    fireEvent.click(screen.getByText('Excluir'));
    fireEvent.click(screen.getByText('stub-confirm'));
    expect(await screen.findByText(/Não foi possível excluir o atleta/i)).toBeInTheDocument();
  });

  it('"Gerar planos" está desabilitado sem seleção e não abre o dialog de lote', () => {
    renderPage();
    const btn = screen.getByRole('button', { name: /Gerar planos/i });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(screen.queryByText('stub-batch')).not.toBeInTheDocument();
  });
});

describe('CoachAthletesPage — coluna de vencimento do plano', () => {
  function renderComRoster(roster: Array<Omit<CoachAtletaResumo, 'hasPendingSuggestion'>>) {
    vi.clearAllMocks();
    vi.mocked(useCoachRoster).mockReturnValue({
      roster: roster.map((a) => ({ hasPendingSuggestion: false, ...a })),
      loading: false,
      error: null,
      fetchRoster: vi.fn().mockResolvedValue(undefined),
    });
    return render(
      <MemoryRouter initialEntries={['/coach/athletes']}>
        <CoachAthletesPage />
      </MemoryRouter>,
    );
  }

  it('exibe "—" sem badge quando nextDueDate ausente', () => {
    renderComRoster([{ atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32 }]);
    expect(screen.getByTestId('cell-vencimentoPlano-a1')).toHaveTextContent('—');
  });

  it('exibe badge Vencido quando billingStatus é OVERDUE', () => {
    renderComRoster([{
      atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32,
      nextDueDate: '2026-06-01', billingStatus: 'OVERDUE',
    }]);
    expect(screen.getByTestId('cell-vencimentoPlano-a1')).toHaveTextContent('Vencido');
  });

  it('exibe badge Vence em breve quando billingStatus é DUE_SOON', () => {
    renderComRoster([{
      atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32,
      nextDueDate: '2026-07-20', billingStatus: 'DUE_SOON',
    }]);
    expect(screen.getByTestId('cell-vencimentoPlano-a1')).toHaveTextContent('Vence em breve');
  });

  it('exibe badge Em dia quando billingStatus é UP_TO_DATE', () => {
    renderComRoster([{
      atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32,
      nextDueDate: '2026-12-31', billingStatus: 'UP_TO_DATE',
    }]);
    expect(screen.getByTestId('cell-vencimentoPlano-a1')).toHaveTextContent('Em dia');
  });

  describe('convite de acesso', () => {
    /**
     * O convite existia no backend desde o onboarding de assessoria, mas **nenhuma tela do
     * produto o expunha** — nem havia campo de e-mail no cadastro de atleta. Na prática, era
     * impossível dar acesso a um atleta pela interface.
     */
    it('oferece a ação de enviar convite', () => {
      render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

      expect(screen.getByRole('button', { name: /enviar convite/i })).toBeInTheDocument();
    });

    it('confirmar dispara o convite para o atleta da linha', async () => {
      vi.mocked(AtletasService.convidarAtleta).mockResolvedValue(undefined);
      render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

      await userEvent.click(screen.getByRole('button', { name: /enviar convite/i }));
      await userEvent.click(await screen.findByRole('button', { name: /stub-confirm/i }));

      await waitFor(() => expect(AtletasService.convidarAtleta).toHaveBeenCalledWith('a1'));
      expect(await screen.findByText(/convite enviado para ana silva/i)).toBeInTheDocument();
    });

    /**
     * Sem traduzir o 422, o coach via "não foi possível" e não tinha como saber que a saída era
     * editar o atleta e preencher o e-mail — ele tentaria de novo, indefinidamente.
     */
    it('atleta sem e-mail: a mensagem diz o que fazer', async () => {
      vi.mocked(AtletasService.convidarAtleta)
        .mockRejectedValue(Object.assign(new Error('HTTP 422'), { status: 422 }));
      render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

      await userEvent.click(screen.getByRole('button', { name: /enviar convite/i }));
      await userEvent.click(await screen.findByRole('button', { name: /stub-confirm/i }));

      const alerta = await screen.findByText(/não tem e-mail cadastrado/i);
      expect(alerta).toBeInTheDocument();
      expect(alerta.textContent).toMatch(/edite o atleta/i);
    });

    /**
     * O 409 tem dois motivos no backend: atleta que já tem conta (com `code`) e corrida de duas
     * emissões (sem `code`). Decidir pelo status faria o coach ouvir "já tem conta" numa corrida.
     * O erro é um `ApiError` real, como o cliente gerado o lança, para o `body.code` chegar do jeito
     * que chega em produção.
     */
    const conflito = (body: Record<string, unknown>) =>
      new ApiError(
        { method: 'POST', url: '/api/v1/atletas/a1/convite' },
        { url: '/api/v1/atletas/a1/convite', ok: false, status: 409, statusText: 'Conflict', body },
        'Conflict',
      );

    it('atleta que já tem conta: a mensagem manda entrar pelo login', async () => {
      vi.mocked(AtletasService.convidarAtleta).mockRejectedValue(
        conflito({ status: 409, error: 'Conflict', message: 'texto do servidor', code: 'ATLETA_JA_VINCULADO' }),
      );
      render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

      await userEvent.click(screen.getByRole('button', { name: /enviar convite/i }));
      await userEvent.click(await screen.findByRole('button', { name: /stub-confirm/i }));

      expect(await screen.findByText(
        'Ana Silva já tem conta de acesso. Peça para entrar pelo login; um novo convite não é necessário.',
      )).toBeInTheDocument();
      expect(screen.queryByText(/texto do servidor/i)).not.toBeInTheDocument();
    });

    it('409 de corrida de emissões (sem code) mantém a mensagem genérica', async () => {
      vi.mocked(AtletasService.convidarAtleta).mockRejectedValue(
        conflito({ status: 409, error: 'Conflict', message: 'Já existe um convite sendo emitido para este atleta; tente de novo' }),
      );
      render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

      await userEvent.click(screen.getByRole('button', { name: /enviar convite/i }));
      await userEvent.click(await screen.findByRole('button', { name: /stub-confirm/i }));

      expect(await screen.findByText('Não foi possível enviar o convite.')).toBeInTheDocument();
      expect(screen.queryByText(/já tem conta de acesso/i)).not.toBeInTheDocument();
    });
  });
});

/**
 * Viewport compacto (< lg, 1200px): as colunas somavam ~1.050px fixos e a grade rolava na
 * horizontal, escondendo "Última atividade" e as ações — o que o coach mais precisa na triagem.
 */
describe('CoachAthletesPage — colunas em viewport compacto', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reactRouter.useOutletContext).mockReturnValue({
      reviewFetchPendentes,
    } satisfies Partial<CoachLayoutOutletContext> as unknown as CoachLayoutOutletContext);
    vi.mocked(useCoachRoster).mockReturnValue({
      roster: ROSTER,
      loading: false,
      error: null,
      fetchRoster: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('abaixo de 1200px, oculta fase, volume semanal e vencimento — e mantém o essencial', () => {
    simularLarguraDaTela(1100);
    render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

    expect(screen.queryByText('Fase')).not.toBeInTheDocument();
    expect(screen.queryByText('Vol. sem. (km)')).not.toBeInTheDocument();
    expect(screen.queryByText('Vencimento')).not.toBeInTheDocument();

    for (const header of ['Atleta', 'Status', 'CTL', 'ATL', 'TSB', 'ACWR', 'Última atividade', 'Ações']) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
  });

  it('em tela larga, todas as colunas aparecem', () => {
    simularLarguraDaTela(1440);
    render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

    expect(screen.getByText('Fase')).toBeInTheDocument();
    expect(screen.getByText('Vol. sem. (km)')).toBeInTheDocument();
    expect(screen.getByText('Vencimento')).toBeInTheDocument();
  });
});
