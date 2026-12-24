import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import AthletePlanPage from './AthletePlanPage';
import { useAthletePlan } from '../../../hooks/useAthletePlan';
import { useAthleteProvas } from '../../../hooks/useAthleteProvas';
import type { PlanoSemanal } from '../../../types/PlanoSemanal';
import { AthleteWorkoutTodayService } from '../../../api/services/AthleteWorkoutTodayService';
import { ApiError } from '../../../api/core/ApiError';

const navigateMock = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const mod = await importOriginal<typeof import('react-router')>();
  return { ...mod, useNavigate: () => navigateMock };
});
vi.mock('../../../hooks/useAthletePlan');
vi.mock('../../../hooks/useAthleteProvas');

// Router real (não MemoryRouter): o `WorkoutDetailDrawer` passou a ter um `Link` de
// `react-router` para o modo treino — precisa de contexto de rota mesmo fora do App.
function renderPage() {
  const router = createHashRouter([{ path: '/', element: <AthletePlanPage /> }]);
  return render(<RouterProvider router={router} />);
}

const noop = vi.fn();
const HOJE = new Date(2026, 6, 1, 9, 0, 0); // quarta, 1 de julho

const PLANO: PlanoSemanal = {
  id: 'p1', atletaId: 'a1', semanaInicio: '2026-06-29', semanaFim: '2026-07-05',
  volumePlanejadoKm: 40, volumeRealizadoKm: 22, volumeAlvoKm: 45, status: 'ATIVO',
  objetivoSemanal: 'Semana de construção',
  treinosPlanejados: [
    { tipoTreino: 'FACIL', distanciaKm: 8, dataTreino: '2026-06-29', descricao: 'Trote leve',
      duracaoMin: '00:45:00', statusTreino: 'REALIZADO', diaSemana: 'SEGUNDA' },
    { tipoTreino: 'INTERVALADO', distanciaKm: 10, dataTreino: '2026-07-01', descricao: '6x1km',
      tssPlanejado: 90, duracaoMin: '01:05:00', statusTreino: 'PENDENTE', diaSemana: 'QUARTA',
      etapas: [
        { ordem: 1, tipoEtapa: 'AQUECIMENTO', duracaoMin: 10, descricaoEtapa: 'Trote' },
        { ordem: 2, tipoEtapa: 'ESFORCO', duracaoMin: 4, blocoId: 'b1', blocoRepeticoes: 2 },
        { ordem: 3, tipoEtapa: 'RECUPERACAO', duracaoMin: 2, blocoId: 'b1', blocoRepeticoes: 2 },
        { ordem: 4, tipoEtapa: 'ESFORCO', duracaoMin: 4, blocoId: 'b1', blocoRepeticoes: 2 },
        { ordem: 5, tipoEtapa: 'RECUPERACAO', duracaoMin: 2, blocoId: 'b1', blocoRepeticoes: 2 },
      ] },
    { tipoTreino: 'LONGO', distanciaKm: 16, dataTreino: '2026-07-04', descricao: 'Longo em Z2',
      duracaoMin: '01:30:00', statusTreino: 'PENDENTE', diaSemana: 'SABADO' },
  ],
};

function mock(plano: PlanoSemanal | null, extra: Partial<ReturnType<typeof useAthletePlan>> = {}) {
  vi.mocked(useAthletePlan).mockReturnValue({ plano, loading: false, error: null, fetchPlano: noop, ...extra });
}

describe('AthletePlanPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(HOJE);
    vi.mocked(useAthleteProvas).mockReturnValue({ provas: [], loading: false, error: null, fetchProvas: noop });
  });
  afterEach(() => vi.useRealTimers());

  it('sete linhas, volume em km com uma casa, rodapé neutro, sem TSS e sem juízo', () => {
    mock(PLANO);
    renderPage();
    expect(screen.getAllByTestId('week-agenda-row')).toHaveLength(7);
    const volume = screen.getByTestId('plan-volume');
    expect(volume).toHaveTextContent('22,0');
    expect(volume).toHaveTextContent('/ 40 km');
    expect(volume).toHaveTextContent('Dia 3 de 7');
    expect(volume).toHaveTextContent('1 de 3 treinos feitos');
    expect(screen.getByText(/Semana de construção/)).toBeInTheDocument();
    expect(screen.queryByText(/TSS/)).toBeNull();
    expect(screen.queryByText(/semana leve|abaixo do planejado|ótima execução/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /anterior|próxima semana/i })).toBeNull();
  });

  it('hoje começa expandido (treino com etapas abre o detalhe, não a expansão inline)', async () => {
    mock(PLANO);
    renderPage();
    const hoje = screen.getAllByTestId('week-agenda-row').find((r) => r.dataset.today === 'true')!;
    expect(hoje).toHaveTextContent(/intervalado/i);
    // Linha com etapas: o toque abre o drawer com o perfil do treino e a série 2×.
    expect(within(hoje).getByRole('button')).toHaveAttribute('aria-haspopup', 'dialog');
    await userEvent.click(within(hoje).getByRole('button'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('workout-profile')).toBeInTheDocument();
    expect(within(dialog).getAllByTestId('workout-block').length).toBeGreaterThanOrEqual(5);
    expect(within(dialog).getByTestId('repeat-bracket')).toHaveTextContent('2×');
    expect(within(dialog).getByRole('link', { name: /ver etapas e começar/i })).toHaveAttribute('href', '#/athlete/workout/today');
    await userEvent.click(within(dialog).getByRole('button', { name: /registrar treino/i }));
    expect(navigateMock).toHaveBeenCalledWith('/athlete/training/log');
  });

  it('linha sem etapas expande e colapsa (aria-expanded) e mostra a descrição', async () => {
    mock(PLANO);
    renderPage();
    const sabado = screen.getAllByTestId('week-agenda-row').find((r) => r.textContent?.includes('Longo'))!;
    const botao = within(sabado).getByRole('button');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    expect(within(sabado).getByText('Longo em Z2')).toBeInTheDocument();
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'false');
  });

  it('descanso não é clicável; status por ícone via data-status, sem borda lateral', () => {
    mock(PLANO);
    renderPage();
    const linhas = screen.getAllByTestId('week-agenda-row');
    expect(linhas.map((r) => r.dataset.status)).toEqual(['concluido', 'descanso', 'pendente', 'descanso', 'descanso', 'futuro', 'descanso']);
    expect(linhas.map((r) => r.dataset.today)).toEqual([undefined, undefined, 'true', undefined, undefined, undefined, undefined]);
    const descanso = linhas[1];
    expect(within(descanso).queryByRole('button')).toBeNull();
    expect(linhas.some((r) => getComputedStyle(r).borderLeftWidth === '4px')).toBe(false);
  });

  it('plano de outra semana (aprovado adiantado): nada expandido e subtítulo com o intervalo', () => {
    mock({ ...PLANO, semanaInicio: '2026-07-06', semanaFim: '2026-07-12', treinosPlanejados: [] });
    renderPage();
    expect(screen.getByText(/Semana de 6 – 12 de jul/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { expanded: true })).toBeNull();
    expect(screen.getByTestId('plan-volume')).toHaveTextContent(/semana ainda não começou/i);
  });

  it('estado vazio quando não há plano aprovado', () => {
    mock(null);
    renderPage();
    expect(screen.getByText(/ainda não aprovou o plano desta semana/i)).toBeInTheDocument();
  });

  it('estado de erro com retry', () => {
    mock(null, { error: new Error('boom') });
    renderPage();
    expect(screen.getByText(/não foi possível carregar seu plano/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });

  it('spinner enquanto carrega sem dado', () => {
    mock(null, { loading: true });
    renderPage();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('faixa da prova-alvo acima do plano: sem provas convida a cadastrar; com alvo mostra a prova', () => {
    mock(PLANO);
    renderPage();
    expect(screen.getByTestId('race-target-banner')).toHaveAttribute('data-state', 'vazio');
    expect(screen.getByRole('link', { name: /cadastrar prova/i })).toHaveAttribute('href', '#/athlete/races/new');

    vi.mocked(useAthleteProvas).mockReturnValue({
      provas: [{ id: 'r1', nomeProva: 'Maratona SP', dataProva: '2026-11-01', tipoProva: 'MARATONA', distancia: 'KM_42', provaAlvo: true, semanasFaltando: 17, semanasPreparacao: 16 }],
      loading: false, error: null, fetchProvas: noop,
    });
    renderPage();
    const banners = screen.getAllByTestId('race-target-banner');
    expect(banners[banners.length - 1]).toHaveAttribute('data-state', 'alvo');
    expect(banners[banners.length - 1]).toHaveTextContent('Maratona SP');
  });

  // add-reopened-plan-workout-freeze, D5: o treino em revisão vem omitido; o dia mostra o selo.
  it('plano em revisão: selo no topo e selo no dia, que não vira descanso nem "sem treino"', () => {
    mock({ ...PLANO, emRevisao: true, diasEmRevisao: ['2026-07-02'], restDays: [{ dayOfWeek: 'QUINTA', reason: 'x' }] });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Seu coach está ajustando este plano.');
    const quinta = screen.getAllByTestId('week-agenda-row')[3];
    expect(quinta).toHaveAttribute('data-in-review', 'true');
    expect(quinta).toHaveTextContent('Treino em ajuste');
    expect(quinta).toHaveTextContent('Ele aparece aqui quando for aprovado.');
    expect(quinta).not.toHaveTextContent(/Sem treino|Descanso/);
    expect(within(quinta).queryByRole('button')).toBeNull();
    expect(screen.getAllByText('Treino em ajuste')).toHaveLength(1);
  });

  it('plano fora de revisão: sem selo', () => {
    mock({ ...PLANO, emRevisao: false, diasEmRevisao: [] });
    renderPage();
    expect(screen.queryByTestId('plan-in-review')).toBeNull();
    expect(screen.queryByText('Treino em ajuste')).toBeNull();
  });

  it('a faixa aparece mesmo sem plano aprovado', () => {
    mock(null);
    renderPage();
    expect(screen.getByTestId('race-target-banner')).toBeInTheDocument();
    expect(screen.getByText(/ainda não aprovou o plano/i)).toBeInTheDocument();
  });

  describe('declaração de pulo pela agenda (3.3, 3.5, 3.12, 3.13)', () => {
    // Sábado 19/12 no fuso do atleta, aparelho na segunda: a resposta da 2.15 traz a semana corrente.
    const SEMANA: PlanoSemanal = {
      id: 'p2', atletaId: 'a1', semanaInicio: '2026-12-14', semanaFim: '2026-12-20', hoje: '2026-12-19',
      volumePlanejadoKm: 30, volumeRealizadoKm: 0, volumeAlvoKm: 30, status: 'EM_ANDAMENTO',
      treinosPlanejados: [
        { id: 't-qui', tipoTreino: 'FACIL', distanciaKm: 8, dataTreino: '2026-12-17', descricao: 'Trote',
          statusTreino: 'PENDENTE', diaSemana: 'QUINTA' },
        { id: 't-sex', tipoTreino: 'INTERVALADO', distanciaKm: 10, dataTreino: '2026-12-18', statusTreino: 'PENDENTE',
          diaSemana: 'SEXTA', etapas: [{ ordem: 1, tipoEtapa: 'AQUECIMENTO', duracaoMin: 10, descricaoEtapa: 'Trote' }] },
      ],
    };
    const linha = (iso: string) => screen.getAllByTestId('week-agenda-row')
      .find((r) => within(r).queryAllByRole('button')[0]?.getAttribute('aria-label')?.includes(` ${Number(iso.slice(8))},`))!;
    const abrir = (iso: string) => userEvent.click(within(linha(iso)).getAllByRole('button')[0]);

    beforeEach(() => vi.setSystemTime(new Date(2026, 11, 21, 9, 0, 0)));

    it('3.13: mostra a semana corrente do plano recebido e a linha de quinta oferece "Pulei este treino"', async () => {
      mock(SEMANA);
      renderPage();
      expect(screen.getByText(/14 – 20 de dez/)).toBeInTheDocument();
      await abrir('2026-12-17');
      expect(within(linha('2026-12-17')).getByRole('button', { name: /pulei este treino/i })).toBeInTheDocument();
    });

    it('3.3: linha expandida envia o motivo e recarrega o plano', async () => {
      const fetchPlano = vi.fn();
      mock(SEMANA, { fetchPlano });
      const pular = vi.spyOn(AthleteWorkoutTodayService, 'pularTreino').mockResolvedValue({} as never);
      renderPage();
      await abrir('2026-12-17');
      await userEvent.click(within(linha('2026-12-17')).getByRole('button', { name: /pulei este treino/i }));
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(within(dialog).getByRole('radio', { name: /^dor$/i }));
      await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));
      expect(pular).toHaveBeenCalledWith('t-qui', 'DOR');
      expect(fetchPlano).toHaveBeenCalledTimes(2);
    });

    it('3.3: drawer do treino com etapas também oferece a declaração', async () => {
      mock(SEMANA);
      const pular = vi.spyOn(AthleteWorkoutTodayService, 'pularTreino').mockResolvedValue({} as never);
      renderPage();
      await abrir('2026-12-18');
      const drawer = await screen.findByRole('dialog');
      await userEvent.click(within(drawer).getByRole('button', { name: /pulei este treino/i }));
      const confirmar = await screen.findByRole('button', { name: /confirmar/i });
      await userEvent.click(confirmar);
      expect(pular).toHaveBeenCalledWith('t-sex', undefined);
    });

    it('QA: o motivo do pulo anterior não fica marcado ao declarar outro dia', async () => {
      mock(SEMANA);
      vi.spyOn(AthleteWorkoutTodayService, 'pularTreino').mockResolvedValue({} as never);
      renderPage();
      await abrir('2026-12-17');
      await userEvent.click(within(linha('2026-12-17')).getByRole('button', { name: /pulei este treino/i }));
      let dialog = await screen.findByRole('dialog');
      await userEvent.click(within(dialog).getByRole('radio', { name: /^dor$/i }));
      await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      await abrir('2026-12-18');
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /pulei este treino/i }));
      dialog = await screen.findByRole('dialog', { name: /pulei este treino/i });
      expect(within(dialog).getByRole('radio', { name: /^dor$/i })).toHaveAttribute('aria-checked', 'false');
    });

    it('QA: Esc não fecha o diálogo enquanto a declaração está em envio', async () => {
      mock(SEMANA);
      vi.spyOn(AthleteWorkoutTodayService, 'pularTreino').mockReturnValue(new Promise(() => {}) as never);
      renderPage();
      await abrir('2026-12-17');
      await userEvent.click(within(linha('2026-12-17')).getByRole('button', { name: /pulei este treino/i }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /confirmar/i }));
      // o Confirmar desabilitado perde o foco; o Esc vai direto no diálogo, onde o MUI escuta.
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      // espera a transição de saída do MUI: sem isso o diálogo ainda está no DOM mesmo fechando.
      await new Promise((r) => setTimeout(r, 600));
      expect(screen.getByRole('button', { name: /confirmando/i })).toBeVisible();
    });

    it('3.3/3.12: semana já fechada para o atleta (plano.hoje na segunda) não oferece', async () => {
      mock({ ...SEMANA, hoje: '2026-12-21' });
      renderPage();
      await abrir('2026-12-17');
      expect(screen.queryByRole('button', { name: /pulei este treino/i })).toBeNull();
    });

    it('3.12: 422 mostra a mensagem do backend e recarrega o plano', async () => {
      const fetchPlano = vi.fn();
      mock(SEMANA, { fetchPlano });
      vi.spyOn(AthleteWorkoutTodayService, 'pularTreino').mockRejectedValue(new ApiError(
        { method: 'POST', url: '' }, { url: '', ok: false, status: 422, statusText: '', body: { message: 'A semana deste treino já fechou' } }, 'x'));
      renderPage();
      await abrir('2026-12-17');
      await userEvent.click(within(linha('2026-12-17')).getByRole('button', { name: /pulei este treino/i }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /confirmar/i }));
      expect(await screen.findByText('A semana deste treino já fechou')).toBeInTheDocument();
      expect(fetchPlano).toHaveBeenCalledTimes(2);
    });
  });
});
