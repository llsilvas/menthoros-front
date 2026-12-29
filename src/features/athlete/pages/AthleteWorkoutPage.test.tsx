import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import AthleteWorkoutPage from './AthleteWorkoutPage';
import { useTodayWorkout } from '../hooks/useTodayWorkout';
import { useAthleteFeedback } from '../hooks/useAthleteFeedback';
import type { TreinoHoje } from '../../../types/AthleteWorkoutToday';

const navigateMock = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const mod = await importOriginal<typeof import('react-router')>();
  return { ...mod, useNavigate: () => navigateMock };
});
vi.mock('../hooks/useTodayWorkout');
vi.mock('../hooks/useAthleteFeedback');

const fetchTreino = vi.fn();
const pular = vi.fn();
const concluir = vi.fn();
const declararParcial = vi.fn();
const enviarFeedback = vi.fn();
const confirmProposal = vi.fn();
const dismissProposal = vi.fn();
const markProposalShown = vi.fn();

const TREINO: TreinoHoje = {
  hoje: '2026-08-27',
  id: 't1',
  tipoTreino: 'INTERVALADO',
  descricao: '2x(4/2)',
  duracaoMin: 45,
  zonaAlvo: 'Z4',
  statusTreino: 'PENDENTE',
  etapas: [
    { ordem: 1, tipoEtapa: 'AQUECIMENTO', descricao: 'Trote', duracaoMin: 10, alvoPrimario: 'NENHUM' },
    { ordem: 2, tipoEtapa: 'INTERVALADO', descricao: 'Tiro', duracaoMin: 4, alvoPrimario: 'FC', fcAlvoMin: 145, fcAlvoMax: 151, textoSecundario: '4:30-4:45' },
    { ordem: 3, tipoEtapa: 'RECUPERACAO', descricao: 'Trote leve', duracaoMin: 2, alvoPrimario: 'PACE', paceAlvo: '6:00' },
  ],
};

function mock(extra: Partial<ReturnType<typeof useTodayWorkout>> = {}) {
  vi.mocked(useTodayWorkout).mockReturnValue({
    treino: TREINO, loading: false, error: null, fetchTreino, pular, pulando: false, pularError: null,
    concluir, concluindo: false, concluirError: null,
    declararParcial, declarandoParcial: false, parcialError: null,
    confirmProposal, dismissProposal, answeringProposal: false, proposalError: null, markProposalShown,
    ...extra,
  });
  vi.mocked(useAthleteFeedback).mockReturnValue({ enviar: enviarFeedback, enviando: false, error: null });
}

function renderPage() {
  const router = createHashRouter([{ path: '/', element: <AthleteWorkoutPage /> }]);
  return render(<RouterProvider router={router} />);
}

describe('AthleteWorkoutPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('busca o treino de hoje ao montar', () => {
    mock();
    renderPage();
    expect(fetchTreino).toHaveBeenCalled();
  });

  it('mostra o perfil, as etapas com alvo e o botão "Concluí o treino" sem scroll (até 4 etapas)', () => {
    mock();
    renderPage();
    expect(screen.getByTestId('workout-profile')).toBeInTheDocument();
    const etapas = screen.getAllByTestId('workout-today-etapa');
    expect(etapas).toHaveLength(3);
    expect(within(etapas[1]).getByText(/145–151 bpm/)).toBeInTheDocument();
    expect(within(etapas[1]).getByText(/4:30-4:45/)).toBeInTheDocument();
    expect(within(etapas[2]).getByText(/6:00 \/km/)).toBeInTheDocument();
    const acoes = screen.getByTestId('workout-today-actions');
    expect(getComputedStyle(acoes).position).toBe('sticky');
    expect(screen.getByRole('button', { name: /concluí o treino/i })).toBeInTheDocument();
  });

  it('"Concluí o treino" conclui no backend, sem navegar ao registro manual (A1)', async () => {
    mock();
    concluir.mockResolvedValue({ ...TREINO, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /concluí o treino/i }));
    expect(concluir).toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('o passo de relato aparece na mesma tela depois do toque; pular não envia nada (A9)', async () => {
    mock();
    concluir.mockResolvedValue({ ...TREINO, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' });
    renderPage();
    expect(screen.queryByText(/como foi\?/i)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /concluí o treino/i }));
    expect(await screen.findByText(/como foi\?/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^pular$/i }));
    expect(screen.queryByText(/como foi\?/i)).toBeNull();
    expect(enviarFeedback).not.toHaveBeenCalled();
  });

  it('depois de "Concluí o treino" o foco vai para o título do relato', async () => {
    mock();
    concluir.mockResolvedValue({ ...TREINO, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /concluí o treino/i }));
    expect(await screen.findByText(/como foi\?/i)).toHaveFocus();
  });

  it('o relato vai para o realizado da conclusão', async () => {
    mock();
    concluir.mockResolvedValue({ ...TREINO, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' });
    enviarFeedback.mockResolvedValue({ id: 'r1' });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /concluí o treino/i }));
    const rpe = await screen.findByRole('radiogroup', { name: /percepção de esforço/i });
    await userEvent.click(within(rpe).getByRole('radio', { name: '7' }));
    await userEvent.click(screen.getByRole('button', { name: /^enviar$/i }));

    expect(enviarFeedback).toHaveBeenCalledWith('r1', { percepcaoEsforco: 7 });
    expect(screen.queryByText(/como foi\?/i)).toBeNull();
  });

  it('conclusão recusada (422) mostra a mensagem do backend', () => {
    mock({ concluirError: new Error('Execução parcial já declarada') });
    renderPage();
    expect(screen.getByText('Execução parcial já declarada')).toBeInTheDocument();
  });

  it('treino já concluído: estado de concluído, sem "Concluí o treino" nem pulo', () => {
    mock({ treino: { ...TREINO, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' } });
    renderPage();
    expect(screen.getByText(/treino concluído/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /concluí o treino/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /não vou conseguir hoje/i })).toBeNull();
  });

  it('treino parcial: estado parcial visível, sem "Concluí o treino" (A3)', () => {
    mock({ treino: { ...TREINO, statusTreino: 'PARCIAL', fracaoExecucao: 0.5 } });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent(/feito em parte.*50% do treino/i);
    expect(screen.queryByRole('button', { name: /concluí o treino/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /fiz só uma parte/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /não vou conseguir hoje/i })).toBeNull();
  });

  it('parcial sem fração (prescrito zero): estado parcial sem percentual', () => {
    mock({ treino: { ...TREINO, etapas: [], duracaoMin: undefined, statusTreino: 'PARCIAL' } });
    renderPage();
    expect(screen.getByText(/feito em parte/i)).toBeInTheDocument();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('"Fiz só uma parte" com etapas: um toque na contagem declara o parcial (A3)', async () => {
    mock();
    declararParcial.mockResolvedValue({ ...TREINO, statusTreino: 'PARCIAL', fracaoExecucao: 0.667 });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /fiz só uma parte/i }));
    await userEvent.click(screen.getByRole('button', { name: '2 de 3' }));
    expect(declararParcial).toHaveBeenCalledWith({ etapasConcluidas: 2 });
  });

  it('"Fiz só uma parte" sem etapas: minutos feitos', async () => {
    mock({ treino: { ...TREINO, etapas: [], duracaoMin: 60 } });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /fiz só uma parte/i }));
    await userEvent.type(screen.getByRole('spinbutton', { name: /minutos feitos/i }), '30');
    await userEvent.click(screen.getByRole('button', { name: /salvar/i }));
    expect(declararParcial).toHaveBeenCalledWith({ duracaoFeitaMin: 30 });
  });

  it('sem etapas e sem duração prescrita: "Fiz só uma parte" declara direto (N10)', async () => {
    mock({ treino: { ...TREINO, etapas: [], duracaoMin: undefined } });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /fiz só uma parte/i }));
    expect(declararParcial).toHaveBeenCalledWith({});
  });

  it('treino de uma etapa não oferece parcial (não há contagem entre 0 e o total)', () => {
    mock({ treino: { ...TREINO, etapas: [TREINO.etapas![0]] } });
    renderPage();
    expect(screen.queryByRole('button', { name: /fiz só uma parte/i })).toBeNull();
  });

  it('parcial recusado mostra a mensagem do backend no painel', async () => {
    mock({ parcialError: new Error('Fração fora de (0, 1)') });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /fiz só uma parte/i }));
    expect(screen.getByText('Fração fora de (0, 1)')).toBeInTheDocument();
  });

  it('"Não vou conseguir hoje" abre confirmação com motivo opcional e pula', async () => {
    mock();
    pular.mockResolvedValue({ ...TREINO, statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: '2026-08-27T07:00:00' });
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: /não vou conseguir hoje/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /^dor$/i }));
    await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));

    expect(pular).toHaveBeenCalledWith('DOR');
  });

  it('pular sem escolher motivo chama a ação sem argumento', async () => {
    mock();
    pular.mockResolvedValue({ ...TREINO, statusTreino: 'PERDIDO', puladoEm: '2026-08-27T07:00:00' });
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: /não vou conseguir hoje/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));

    expect(pular).toHaveBeenCalledWith(undefined);
  });

  it('treino já pulado: estado de pulo, sem etapas nem "Concluí o treino" (N3)', () => {
    mock({ treino: { ...TREINO, statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: '2026-08-27T07:00:00' } });
    renderPage();
    expect(screen.getByText(/hoje você pulou/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /concluí o treino/i })).toBeNull();
    expect(screen.getByRole('button', { name: /registrar mesmo assim/i })).toBeInTheDocument();
  });

  it('3.11/E7: PERDIDO de hoje sem puladoEm (encerramento) mostra "sem registro" com a ação de registrar', () => {
    mock({ treino: { ...TREINO, statusTreino: 'PERDIDO' } });
    renderPage();
    expect(screen.getByText(/sem registro/i)).toBeInTheDocument();
    expect(screen.queryByText(/hoje você pulou/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /concluí o treino/i })).toBeNull();
    expect(screen.getByRole('button', { name: /registrar treino/i })).toBeInTheDocument();
  });

  it('sem treino planejado hoje: estado vazio; "Registrar treino" abre o registro manual avulso (A4)', async () => {
    mock({ treino: null });
    renderPage();
    expect(screen.getByText(/nenhum treino planejado para hoje/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /registrar treino/i }));
    expect(navigateMock).toHaveBeenCalledWith('/athlete/training/log', { state: { tipo: undefined, duracaoMinutos: undefined } });
  });

  it('estado de erro com retry', () => {
    mock({ treino: null, error: new Error('boom') });
    renderPage();
    expect(screen.getByText(/não foi possível carregar/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });

  it('spinner enquanto carrega sem dado', () => {
    mock({ treino: null, loading: true });
    renderPage();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  describe('proposta de parcial', () => {
    const COM_PROPOSTA: TreinoHoje = {
      ...TREINO, duracaoMin: 55, etapas: [TREINO.etapas![0]],
      partialProposal: { activityId: 'a1', fraction: 0.611, doneDurationMin: 34 },
    };

    it('mostra o que o relógio registrou e avisa a exibição, mantendo as ações (A1)', () => {
      mock({ treino: COM_PROPOSTA });
      renderPage();
      expect(screen.getByText('Seu relógio registrou 34 de 55 min (61%)')).toBeInTheDocument();
      expect(markProposalShown).toHaveBeenCalledWith('t1');
      expect(screen.getByRole('button', { name: /concluí o treino/i })).toBeInTheDocument();
    });

    it('confirmar envia o planejado, a atividade e a fração exibida (A2)', async () => {
      mock({ treino: COM_PROPOSTA });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /^confirmar$/i }));
      expect(confirmProposal).toHaveBeenCalledWith('t1', 'a1', 0.611);
    });

    it('recusar envia só o planejado (A3)', async () => {
      mock({ treino: COM_PROPOSTA });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /não registrar como parcial/i }));
      expect(dismissProposal).toHaveBeenCalledWith('t1');
    });

    it('com a resposta em andamento, as outras ações ficam travadas', () => {
      mock({ treino: COM_PROPOSTA, answeringProposal: true });
      renderPage();
      expect(screen.getByRole('button', { name: /concluí o treino/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /não vou conseguir hoje/i })).toBeDisabled();
    });

    it('o erro aparece mesmo quando a recarga volta sem treino hoje', () => {
      mock({ treino: null, proposalError: new Error('A proposta não vale mais') });
      renderPage();
      expect(screen.getByText('A proposta não vale mais')).toBeInTheDocument();
    });

    it('sem proposta não há cartão; o erro da ação aparece', () => {
      mock({ proposalError: new Error('O treino mudou. Confira e tente de novo.') });
      renderPage();
      expect(screen.queryByTestId('partial-proposal')).toBeNull();
      expect(screen.getByText('O treino mudou. Confira e tente de novo.')).toBeInTheDocument();
    });
  });
});
