import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import CoachAthletesPage from './CoachAthletesPage';
import { describeAthleteSaveError } from '../../../components/features/atleta/describeAthleteSaveError';
import { useCoachRoster } from '../../../hooks/useCoachRoster';
import { AtletasService } from '../../../api/services/AtletasService';
import type { Atleta } from '../../../types/Atleta';
import type { CoachAtletaResumo } from '../../../types/Coach';
import { CONFLICT_MESSAGE, buildApiError } from '../../../test/apiError';

vi.mock('../../../hooks/useCoachRoster');
vi.mock('../../../api/services/AtletasService');
vi.mock('@mui/x-data-grid', () => import('../../../test/dataGridStub'));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useOutletContext: () => ({ reviewFetchPendentes: async () => undefined }),
}));
// Arquivo separado do saveError.test: este mock vale para o módulo inteiro e lá a função roda sem espião.
vi.mock('../../../components/features/atleta/describeAthleteSaveError', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../components/features/atleta/describeAthleteSaveError')>();
  return { ...actual, describeAthleteSaveError: vi.fn(actual.describeAthleteSaveError) };
});

it('o ApiError original, com status e code, chega ao diálogo do treinador', async () => {
  const recusa = buildApiError(409, { message: CONFLICT_MESSAGE, code: 'LESAO_REPORTADA_NAO_VISTA' });
  vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValue({
    id: 'a1', nome: 'Ana Silva', dataNascimento: '1993-05-15', sexo: 'FEMININO', pesoKg: 70, alturaCm: 170,
    objetivo: 'Correr 10K', nivelExperiencia: 'AVANCADO', diasDisponiveis: ['QUARTA'], diaPreferidoLongo: 'QUARTA', temLesao: false,
  } as Atleta);
  vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(recusa);
  vi.mocked(useCoachRoster).mockReturnValue({
    roster: [{ atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32 } as CoachAtletaResumo],
    loading: false,
    error: null,
    fetchRoster: vi.fn().mockResolvedValue(undefined),
  });
  const user = userEvent.setup();
  render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);

  await user.click(screen.getByRole('button', { name: 'Editar' }));
  await user.click(await screen.findByRole('button', { name: 'Salvar alterações' }));

  expect(await screen.findByText(CONFLICT_MESSAGE)).toBeInTheDocument();
  expect(vi.mocked(describeAthleteSaveError).mock.calls[0][0]).toBe(recusa);
  expect(describeAthleteSaveError).toHaveReturnedWith({ message: CONFLICT_MESSAGE, code: 'LESAO_REPORTADA_NAO_VISTA' });
});
