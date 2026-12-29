import { useCallback, useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import CoachAthletesPage from './CoachAthletesPage';
import { useCoachRoster } from '../../../hooks/useCoachRoster';
import { AtletasService } from '../../../api/services/AtletasService';
import type { CoachAtletaResumo } from '../../../types/Coach';
import { buildApiError } from '../../../test/apiError';

vi.mock('../../../hooks/useCoachRoster');
vi.mock('../../../api/services/AtletasService');
vi.mock('@mui/x-data-grid', () => import('../../../test/dataGridStub'));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useOutletContext: () => ({ reviewFetchPendentes: async () => undefined }),
}));

const linha = (extra: Partial<CoachAtletaResumo>): CoachAtletaResumo => ({
  atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 0, hasPendingSuggestion: false, ...extra,
});

let rosterDoServidor: CoachAtletaResumo[];
const buscarRoster = vi.fn();

function useFakeRoster() {
  const [roster, setRoster] = useState<CoachAtletaResumo[]>([]);
  const fetchRoster = useCallback(async () => {
    buscarRoster();
    setRoster(rosterDoServidor);
  }, []);
  return { roster, loading: false, error: null, fetchRoster };
}

const renderPage = () => render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);
const dialogo = () => within(screen.getByRole('dialog'));

describe('CoachAthletesPage — cadastro pendente', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    rosterDoServidor = [linha({ pendingFields: ['onboarding'], registrationBlocked: true })];
    vi.mocked(useCoachRoster).mockImplementation(useFakeRoster);
    vi.mocked(AtletasService.liberarParaTreino).mockResolvedValue(undefined);
  });

  it('mostra o que falta e não oferece liberar com campo faltando', async () => {
    rosterDoServidor = [linha({ pendingFields: ['pesoKg', 'onboarding'], registrationBlocked: true })];
    renderPage();

    expect(await screen.findByText('Cadastro pendente: falta peso, onboarding ou liberação para treino')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liberar para treino' })).not.toBeInTheDocument();
  });

  it('atleta anterior à regra aparece incompleto, sem ação', async () => {
    rosterDoServidor = [linha({ pendingFields: ['sexo'], registrationBlocked: false })];
    renderPage();

    expect(await screen.findByText('Cadastro incompleto: falta sexo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liberar para treino' })).not.toBeInTheDocument();
  });

  it('libera respondendo sobre lesão e recarrega a carteira', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Liberar para treino' }));
    expect(dialogo().getByRole('button', { name: 'Liberar' })).toBeDisabled();

    await user.click(dialogo().getByRole('radio', { name: 'Sim' }));
    expect(dialogo().getByRole('button', { name: 'Liberar' })).toBeDisabled();
    await user.type(dialogo().getByRole('textbox', { name: /descrição/i }), 'joelho');
    await user.click(dialogo().getByRole('button', { name: 'Liberar' }));

    expect(AtletasService.liberarParaTreino).toHaveBeenCalledWith('a1', { temLesao: true, descricaoLesao: 'joelho' });
    expect(await screen.findByText('Ana Silva liberado para treino.')).toBeInTheDocument();
    await waitFor(() => expect(buscarRoster).toHaveBeenCalledTimes(2));
  });

  it('mostra o motivo da recusa e mantém o diálogo', async () => {
    vi.mocked(AtletasService.liberarParaTreino).mockRejectedValue(
      buildApiError(422, { message: 'Não é possível liberar: falta peso.' }),
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Liberar para treino' }));
    await user.click(dialogo().getByRole('radio', { name: 'Não' }));
    await user.click(dialogo().getByRole('button', { name: 'Liberar' }));

    expect(await dialogo().findByRole('alert')).toHaveTextContent('Não é possível liberar: falta peso.');
    expect(AtletasService.liberarParaTreino).toHaveBeenCalledWith('a1', { temLesao: false });
  });
});
