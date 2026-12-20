import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import AthleteInjuryReportPage from './AthleteInjuryReportPage';
import { useAthleteHome } from '../../../hooks/useAthleteHome';
import { InjuryClearanceService } from '../../../api/services/InjuryClearanceService';

const navigateMock = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const mod = await importOriginal<typeof import('react-router')>();
  return { ...mod, useNavigate: () => navigateMock };
});
vi.mock('../../../hooks/useAthleteHome');
vi.mock('../../../api/services/InjuryClearanceService');

function renderPage(temLesao: boolean) {
  vi.mocked(useAthleteHome).mockReturnValue({
    home: { temLesao }, loading: false, error: null, fetchHome: vi.fn(),
  });
  const router = createHashRouter([{ path: '/', element: <AthleteInjuryReportPage /> }]);
  return render(<RouterProvider router={router} />);
}

describe('AthleteInjuryReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(InjuryClearanceService.reportar).mockResolvedValue({ temLesao: true, descricaoLesao: 'dor no joelho' });
  });

  it('sem lesão ativa a descrição é obrigatória: o envio fica desabilitado até haver texto', async () => {
    renderPage(false);
    const enviar = screen.getByRole('button', { name: /enviar ao treinador/i });
    expect(enviar).toBeDisabled();
    expect(screen.getByText(/obrigatório · até 500 caracteres/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/o que você está sentindo/i), 'dor no joelho');
    expect(enviar).toBeEnabled();
  });

  it('com lesão ativa a descrição é opcional', () => {
    renderPage(true);
    expect(screen.getByRole('button', { name: /enviar ao treinador/i })).toBeEnabled();
    expect(screen.getByText(/opcional · até 500 caracteres/i)).toBeInTheDocument();
  });

  it('envia a descrição sem espaços nas pontas e confirma na própria tela', async () => {
    renderPage(false);
    await userEvent.type(screen.getByLabelText(/o que você está sentindo/i), '  dor no joelho ');
    await userEvent.click(screen.getByRole('button', { name: /enviar ao treinador/i }));

    expect(InjuryClearanceService.reportar).toHaveBeenCalledWith('dor no joelho');
    expect(await screen.findByText(/seu treinador foi avisado/i)).toBeInTheDocument();
  });

  it('com lesão ativa e sem texto envia sem descrição', async () => {
    renderPage(true);
    await userEvent.click(screen.getByRole('button', { name: /enviar ao treinador/i }));
    expect(InjuryClearanceService.reportar).toHaveBeenCalledWith(undefined);
  });

  it('limita o texto a 500 caracteres', async () => {
    renderPage(false);
    const campo = screen.getByLabelText(/o que você está sentindo/i);
    await userEvent.click(campo);
    await userEvent.paste('x'.repeat(520));
    expect((campo as HTMLTextAreaElement).value).toHaveLength(500);
  });

  it('falha no envio mostra o erro e mantém o texto', async () => {
    vi.mocked(InjuryClearanceService.reportar).mockRejectedValue(new Error('500'));
    renderPage(false);
    await userEvent.type(screen.getByLabelText(/o que você está sentindo/i), 'dor');
    await userEvent.click(screen.getByRole('button', { name: /enviar ao treinador/i }));

    expect(await screen.findByText(/não foi possível enviar/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/o que você está sentindo/i)).toHaveValue('dor');
  });

  it('a seta de voltar leva à Home', async () => {
    renderPage(false);
    await userEvent.click(screen.getByRole('button', { name: /voltar ao check-in/i }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/athlete/home'));
  });
});
