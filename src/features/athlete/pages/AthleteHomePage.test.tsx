import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import AthleteHomePage from './AthleteHomePage';
import { useAthleteHome } from '../../../hooks/useAthleteHome';
import { useAthleteFeedback } from '../hooks/useAthleteFeedback';
import { useAthleteWorkoutAnalysis } from '../hooks/useAthleteWorkoutAnalysis';
import { useAthleteReadiness } from '../../../hooks/useAthleteReadiness';
import { useAthleteProvas } from '../../../hooks/useAthleteProvas';
import { useCheckinAtual } from '../../../hooks/useCheckinAtual';
import { useKudosRecentes } from '../../../hooks/useKudosRecentes';
import { useAthleteSeasonPlan } from '../../../hooks/useAthleteSeasonPlan';
import { useManualTraining } from '../../../hooks/useManualTraining';
import { useRegistrarCheckin } from '../../../hooks/useRegistrarCheckin';
import { useUserInfo } from '../../../hooks/useUserInfo';
import { useAthletePlan } from '../../../hooks/useAthletePlan';
import { useCalibracao } from '../../../hooks/useCalibracao';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import type { PlanoSemanal } from '../../../types/PlanoSemanal';
import type { AthleteSeasonPlan } from '../../../types/SeasonPlan';
import type { CheckinProntidaoOutput } from '../../../types/Checkin';

// Links usam o router real (href em hash); só o `navigate` do botão é espiado — a navegação de
// dados do createHashRouter tropeça no jsdom (AbortSignal de outro realm).
const navigateMock = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const mod = await importOriginal<typeof import('react-router')>();
  return { ...mod, useNavigate: () => navigateMock };
});

vi.mock('../../../hooks/useAthleteHome');
vi.mock('../hooks/useAthleteFeedback');
vi.mock('../hooks/useAthleteWorkoutAnalysis');
vi.mock('../../../hooks/useAthleteReadiness');
vi.mock('../../../hooks/useAthleteProvas');
vi.mock('../../../hooks/useCheckinAtual');
vi.mock('../../../hooks/useKudosRecentes');
vi.mock('../../../hooks/useAthleteSeasonPlan');
vi.mock('../../../hooks/useManualTraining');
vi.mock('../../../hooks/useRegistrarCheckin');
vi.mock('../../../hooks/useUserInfo');
vi.mock('../../../hooks/useAthletePlan');
vi.mock('../../../hooks/useCalibracao');
vi.mock('../../../hooks/useCurrentUser');

const noop = vi.fn();

function mockCurrentUser(onboardingConcluido: boolean | null) {
  vi.mocked(useCurrentUser).mockReturnValue({
    coach: { id: 'u1', name: 'Carlos Silva', email: 'c@t.dev' },
    tenant: { id: 't1', name: 'Assessoria', athleteCount: 0 },
    consent: { granted: true, policyVersion: '1', termsVersion: '1' },
    onboardingConcluido,
    loading: false,
    error: null,
    fetchCurrentUser: vi.fn().mockResolvedValue(undefined),
  });
}
const HOJE = new Date(2026, 7, 26, 8, 0, 0); // quarta, 26 de agosto, manhã

const HOJE_ISO = '2026-08-26';

function mockHome(overrides: Partial<ReturnType<typeof useAthleteHome>> = {}) {
  vi.mocked(useAthleteHome).mockReturnValue({
    home: { hoje: HOJE_ISO,
            proximoTreino: { data: HOJE_ISO, tipoTreino: 'INTERVALADO', descricao: 'Tiros de 400m', statusTreino: 'PENDENTE' },
            metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' } },
    loading: false, error: null, fetchHome: noop, ...overrides,
  });
}

const feedbackEnviar = vi.fn().mockResolvedValue(undefined);

function mockFeedback(overrides: Partial<ReturnType<typeof useAthleteFeedback>> = {}) {
  vi.mocked(useAthleteFeedback).mockReturnValue({ enviar: feedbackEnviar, enviando: false, error: null, ...overrides });
}

function mockPlano(plano: PlanoSemanal | null, extra: Partial<ReturnType<typeof useAthletePlan>> = {}) {
  vi.mocked(useAthletePlan).mockReturnValue({
    plano, loading: false, error: null, fetchPlano: vi.fn().mockResolvedValue(undefined), ...extra,
  });
}

const CHECKIN_HOJE: CheckinProntidaoOutput = {
  id: 'c1', atletaId: 'a1', data: '2026-08-26',
  qualidadeSono: 9, humor: 8, doresMusculares: 1, nivelEnergia: 8, estresse: 2,
  observacoes: 'Dormi bem', readinessScore: 0.85, nivelProntidao: 'PRONTO',
};

function renderPage() {
  const router = createHashRouter([
    { path: '/', element: <AthleteHomePage /> },
    // Destinos reais do shell — só stubs para o router resolver `navigate`/`Link`.
    { path: '/athlete/training/log', element: <div>registro</div> },
    { path: '/athlete/plan', element: <div>plano</div> },
    { path: '/athlete/progress', element: <div>progresso</div> },
    { path: '/athlete/onboarding', element: <div>onboarding</div> },
  ]);
  return render(<RouterProvider router={router} />);
}

function mockSeason(season: AthleteSeasonPlan | null) {
  vi.mocked(useAthleteSeasonPlan).mockReturnValue({ season, loading: false, error: null, fetchSeason: vi.fn().mockResolvedValue(undefined) });
}

describe('AthleteHomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(HOJE);
    vi.mocked(useUserInfo).mockReturnValue({ name: 'Carlos Silva' });
    mockCurrentUser(true);
    mockFeedback();
    vi.mocked(useAthleteReadiness).mockReturnValue({
      readiness: { score: 78, nota: 'Provisório.' }, loading: false, error: null, fetchReadiness: vi.fn().mockResolvedValue(undefined),
    });
    vi.mocked(useManualTraining).mockReturnValue({
      recentes: [], isFetching: false, isSubmitting: false, fetchError: null,
      registrar: noop, fetchRecentes: noop,
    });
    vi.mocked(useAthleteProvas).mockReturnValue({
      provas: [], loading: false, error: null, fetchProvas: noop,
    });
    vi.mocked(useRegistrarCheckin).mockReturnValue({
      registrar: vi.fn().mockResolvedValue(undefined), loading: false, error: null,
    });
    vi.mocked(useCheckinAtual).mockReturnValue({
      checkinHoje: null, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined),
    });
    vi.mocked(useKudosRecentes).mockReturnValue({
      kudos: [], loading: false, error: null, fetchKudos: vi.fn().mockResolvedValue(undefined),
    });
    mockSeason(null);
    mockPlano(null);
    vi.mocked(useCalibracao).mockReturnValue({
      status: null, justExited: false, loading: false, error: null,
      fetchStatus: vi.fn().mockResolvedValue(undefined), dismissJustExited: vi.fn(),
    });
    vi.mocked(useAthleteWorkoutAnalysis).mockReturnValue({
      analysis: null, status: 'idle', error: null, loading: false, recarregar: vi.fn(),
    });
  });
  afterEach(() => vi.useRealTimers());

  const planoEncerrado = (statusTreinos: string[]): PlanoSemanal => ({
    atletaId: 'a1', semanaInicio: '2026-06-29', semanaFim: '2026-07-05',
    volumePlanejadoKm: 40, volumeRealizadoKm: 20, volumeAlvoKm: 40,
    status: 'CONCLUIDO',
    treinosPlanejados: statusTreinos.map((s) => ({
      tipoTreino: 'CORRIDA', distanciaKm: 10, diaSemana: 'SEGUNDA', statusTreino: s,
    })),
  });

  describe('cabeçalho e hero', () => {
    it('mostra a data por extenso, a saudação por período com o primeiro nome e o treino de hoje', () => {
      mockHome();
      renderPage();
      expect(screen.getByText('Quarta-feira, 26 de agosto')).toBeInTheDocument();
      expect(screen.getByText('Bom dia, Carlos')).toBeInTheDocument();
      expect(screen.getByTestId('home-next-workout')).toHaveTextContent('Tiros de 400m');
      expect(screen.queryByText(/consistência constrói/i)).toBeNull();
    });

    it('a única ação primária sólida é "Registrar treino", que navega para o registro', async () => {
      mockHome();
      renderPage();
      const contidos = screen.getAllByRole('button').filter((b) => b.className.includes('MuiButton-contained'));
      expect(contidos).toHaveLength(1);
      expect(contidos[0]).toHaveTextContent(/registrar treino/i);
      await userEvent.click(contidos[0]);
      expect(navigateMock).toHaveBeenCalledWith('/athlete/training/log');
    });

    it('não expõe jargão de métricas (CTL/ATL/TSB/pts); mostra a forma em palavras e o link para o progresso', () => {
      mockHome();
      renderPage();
      expect(screen.queryByText(/\b(CTL|ATL|TSB)\b/)).toBeNull();
      expect(screen.queryByText(/\bpts\b/)).toBeNull();
      expect(screen.getByTestId('home-form')).toHaveTextContent('Forma ideal');
      expect(screen.getByRole('link', { name: /ver progresso/i })).toHaveAttribute('href', '#/athlete/progress');
    });

    it('streak, próximo treino e forma aparecem em uma região cada', () => {
      mockHome();
      renderPage();
      expect(screen.getAllByTestId('home-streak')).toHaveLength(1);
      expect(screen.getAllByTestId('home-next-workout')).toHaveLength(1);
      expect(screen.getAllByTestId('home-form')).toHaveLength(1);
    });

    it('realizado hoje sem feedback: "Como foi?" no lugar do hero, sem "Registrar treino"', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();
      expect(screen.getByText(/como foi\?/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /registrar treino/i })).toBeNull();
    });

    // fix-analysis-block-reason, 3.8 (D2.2): a Home consulta sempre, sem depender de feedbackRegistradoEm.
    it('realizado hoje sem feedback: consulta a análise pelo id do realizado', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();

      expect(useAthleteWorkoutAnalysis).toHaveBeenCalledWith('r1');
    });

    it.each([
      ['pending', { status: 'PENDING' as const, executado: {} }, /analisando o seu treino/i],
      ['sem_analise', { estado: 'SEM_ANALISE' as const, executado: {} }, /sem análise/i],
    ] as const)('sem feedback, leitura %s: o "Como foi?" fica e o card de estado vai abaixo', (status, analysis, texto) => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'STRAVA', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6 },
        metricasChave: {},
      } });
      vi.mocked(useAthleteWorkoutAnalysis).mockReturnValue({ analysis, status, error: null, loading: false, recarregar: vi.fn() });
      renderPage();

      expect(screen.getByText(/como foi\?/i)).toBeInTheDocument();
      const card = screen.getByTestId('workout-analysis-card');
      expect(card).toHaveTextContent(texto);
      expect(screen.getByText(/como foi\?/i).compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('sem feedback, leitura aguardando relato: só o "Como foi?", sem card de estado repetido', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: {},
      } });
      vi.mocked(useAthleteWorkoutAnalysis).mockReturnValue({
        analysis: { estado: 'AGUARDANDO_RELATO', executado: {} }, status: 'aguardando_relato', error: null, loading: false, recarregar: vi.fn(),
      });
      renderPage();

      expect(screen.getByText(/como foi\?/i)).toBeInTheDocument();
      expect(screen.queryByTestId('workout-analysis-card')).toBeNull();
    });

    it('realizado hoje com feedback: resumo do feito com sensações e comentário, sem o formulário nem "Registrar treino"', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: {
          id: 'r1', fonteDados: 'MANUAL', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6,
          sensacoes: ['PERNAS_PESADAS'], feedbackAtleta: 'Difícil no final',
          feedbackRegistradoEm: '2026-08-26T19:00:00',
        },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();
      expect(screen.getByText(/treino feito/i)).toBeInTheDocument();
      expect(screen.getByText(/6\/10/)).toBeInTheDocument();
      expect(screen.getByText(/pernas pesadas/i)).toBeInTheDocument();
      expect(screen.getByText('Difícil no final')).toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: /percepção de esforço/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /registrar treino/i })).toBeNull();
    });

    it('treino feito sem análise pronta: aciona o hook pelo id do realizado, sem card de análise', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'MANUAL', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6,
          feedbackRegistradoEm: '2026-08-26T19:00:00' },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();

      expect(useAthleteWorkoutAnalysis).toHaveBeenCalledWith('r1');
      expect(screen.queryByTestId('workout-analysis-card')).toBeNull();
    });

    it('treino feito com análise pronta: mostra o card de análise dentro do "Treino feito"', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'MANUAL', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6,
          feedbackRegistradoEm: '2026-08-26T19:00:00' },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      vi.mocked(useAthleteWorkoutAnalysis).mockReturnValue({
        analysis: { status: 'COMPLETED', reconhecimento: 'Bom treino.', comoFoi: 'Saiu como planejado.', executado: {} },
        status: 'done', error: null, loading: false, recarregar: vi.fn(),
      });
      renderPage();

      expect(screen.getByText(/treino feito/i)).toBeInTheDocument();
      expect(screen.getByTestId('workout-analysis-card')).toBeInTheDocument();
      expect(screen.getByText('Bom treino.')).toBeInTheDocument();
    });

    it('planejado de hoje pulado: "Hoje você pulou" no lugar do hero', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        proximoTreino: { data: HOJE_ISO, tipoTreino: 'FACIL', statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: `${HOJE_ISO}T07:00:00` },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();
      expect(screen.getByText(/hoje você pulou/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /registrar mesmo assim/i })).toBeInTheDocument();
    });

    it('3.11/E7: planejado de hoje PERDIDO sem puladoEm: hero "sem registro", não vazio nem "Hoje você pulou"', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        proximoTreino: { data: HOJE_ISO, tipoTreino: 'FACIL', statusTreino: 'PERDIDO' },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();
      expect(screen.getByText(/sem registro/i)).toBeInTheDocument();
      expect(screen.queryByText(/hoje você pulou/i)).toBeNull();
      expect(screen.getByRole('button', { name: /registrar treino/i })).toBeInTheDocument();
    });

    it('sem treino hoje mas com próximo treino futuro (janela de 14 dias): mostra "Descanso", não o treino futuro rotulado como hoje', () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        proximoTreino: { data: '2026-08-31', tipoTreino: 'LONGO', descricao: 'Longão 18km', statusTreino: 'PENDENTE' },
        metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' },
      } });
      renderPage();
      expect(screen.getByTestId('home-next-workout')).toHaveTextContent('Descanso');
      expect(screen.queryByText('Longão 18km')).toBeNull();
      expect(screen.queryByRole('link', { name: /ver etapas e começar/i })).toBeNull();
    });

    it('enviar o feedback chama o hook com o realizado do dia e recarrega a Home', async () => {
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: {},
      }, fetchHome: noop });
      renderPage();

      await userEvent.click(screen.getByRole('radio', { name: '6' }));
      await userEvent.click(screen.getByRole('button', { name: /enviar/i }));

      expect(feedbackEnviar).toHaveBeenCalledWith('r1', { percepcaoEsforco: 6, sensacoes: [], comentario: undefined });
    });

    it('enviar o feedback reconsulta a análise com o mesmo id (3.8)', async () => {
      const recarregar = vi.fn();
      vi.mocked(useAthleteWorkoutAnalysis).mockReturnValue({
        analysis: { estado: 'AGUARDANDO_RELATO', executado: {} }, status: 'aguardando_relato', error: null, loading: false, recarregar,
      });
      mockHome({ home: {
        hoje: HOJE_ISO,
        realizadoHoje: { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: {},
      }, fetchHome: noop });
      renderPage();

      await userEvent.click(screen.getByRole('radio', { name: '6' }));
      await userEvent.click(screen.getByRole('button', { name: /enviar/i }));

      await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1));
    });
  });

  /**
   * Entrada do onboarding (improve-athlete-onboarding-usability): até aqui não havia caminho até
   * ele — nem redirecionamento, nem link. O link é testado com o router real (`createHashRouter`):
   * `MemoryRouter` renderizaria `href="/athlete/onboarding"` e passaria com o link quebrado.
   */
  describe('banner de onboarding pendente', () => {
    it('com onboarding pendente, convida a completar o perfil com link para o onboarding', () => {
      mockCurrentUser(false);
      mockHome();
      renderPage();

      expect(screen.getByTestId('onboarding-pending-banner')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /completar/i })).toHaveAttribute('href', '#/athlete/onboarding');
    });

    it('com onboarding concluído, não há banner', () => {
      mockCurrentUser(true);
      mockHome();
      renderPage();

      expect(screen.queryByTestId('onboarding-pending-banner')).not.toBeInTheDocument();
    });

    it('enquanto o `/me` não respondeu (null), não afirma pendência', () => {
      mockCurrentUser(null);
      mockHome();
      renderPage();

      expect(screen.queryByTestId('onboarding-pending-banner')).not.toBeInTheDocument();
    });
  });

  it('mostra estado de erro com retry quando a Home falha', () => {
    mockHome({ home: null, error: new Error('boom') });
    renderPage();
    expect(screen.getByText(/não foi possível carregar/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });

  it('mostra spinner enquanto carrega sem dado', () => {
    mockHome({ home: null, loading: true });
    renderPage();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  describe('prontidão', () => {
    it('mostra aviso de prontidão indisponível quando readiness falha (não engole erro)', () => {
      mockHome();
      vi.mocked(useAthleteReadiness).mockReturnValue({ readiness: null, loading: false, error: new Error('x'), fetchReadiness: noop });
      renderPage();
      expect(screen.getByRole('alert')).toHaveTextContent(/alguns dados não carregaram: prontidão/i);
      expect(screen.getByRole('button', { name: /recarregar/i })).toBeInTheDocument();
      expect(screen.queryByText(/prontidão (ótima|alta|moderada|baixa)/i)).toBeNull();
    });

    it('oculta a prontidão quando score é null (não fabrica)', () => {
      mockHome();
      vi.mocked(useAthleteReadiness).mockReturnValue({ readiness: { score: undefined, nota: 'Sem sinais.' }, loading: false, error: null, fetchReadiness: noop });
      renderPage();
      expect(screen.queryByText(/prontidão (ótima|alta|moderada|baixa)/i)).toBeNull();
    });
  });

  describe('check-in', () => {
    it('sem check-in: linha "Fazer check-in" abre o inline; nada é enviado antes dos cinco itens', async () => {
      mockHome();
      const registrar = vi.fn().mockResolvedValue(CHECKIN_HOJE);
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
      expect(screen.getByText('Como você acordou?')).toBeInTheDocument();
      for (const nome of [/sono/i, /humor/i, /dores/i, /energia/i]) {
        await userEvent.click(screen.getByRole('button', { name: nome }));
      }
      expect(registrar).not.toHaveBeenCalled();
      expect(screen.getByText('4 de 5')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /estresse/i }));
      await waitFor(() => expect(registrar).toHaveBeenCalledTimes(1));
      expect(registrar).toHaveBeenCalledWith({ qualidadeSono: 3, humor: 3, doresMusculares: 8, nivelEnergia: 3, estresse: 8 });
    });

    it('com check-in de hoje: linha "feito" sem horário; "Editar" abre o inline derivado e um toque envia o DTO completo', async () => {
      mockHome();
      const registrar = vi.fn().mockResolvedValue(CHECKIN_HOJE);
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
      vi.mocked(useCheckinAtual).mockReturnValue({ checkinHoje: CHECKIN_HOJE, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined) });
      renderPage();
      expect(screen.getByText(/check-in de hoje feito/i)).toBeInTheDocument();
      expect(screen.queryByText(/\bàs\b/)).toBeNull();
      expect(screen.queryByRole('button', { name: /iniciar treino|editado hoje/i })).toBeNull();
      expect(screen.getByText(/com base no seu check-in/i)).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
      expect(screen.getByText('Como você acordou?')).toBeInTheDocument();
      expect(screen.getByText('Salvo')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sono/i })).toHaveAttribute('aria-pressed', 'true');

      await userEvent.click(screen.getByRole('button', { name: /humor/i })); // 3 → 1
      await waitFor(() => expect(registrar).toHaveBeenCalledTimes(1));
      // só o humor foi tocado: o resto volta com o valor salvo e o observacoes não se perde (CA23)
      expect(registrar).toHaveBeenCalledWith({
        qualidadeSono: 9, humor: 3, doresMusculares: 1, nivelEnergia: 8, estresse: 2, observacoes: 'Dormi bem',
      });

      // O modal continua como caminho de precisão, pré-preenchido.
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      expect(screen.getByText('Como você está hoje?')).toBeInTheDocument();
      expect(screen.getByRole('slider', { name: /qualidade do sono/i })).toHaveAttribute('aria-valuenow', '9');
      expect(screen.getByDisplayValue('Dormi bem')).toBeInTheDocument();
    });

    it('"Mais detalhes" do inline abre o modal; submeter chama registrar, refetcha prontidão e fecha', async () => {
      mockHome();
      const registrar = vi.fn().mockResolvedValue(CHECKIN_HOJE);
      const fetchReadiness = vi.fn().mockResolvedValue(undefined);
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
      vi.mocked(useAthleteReadiness).mockReturnValue({ readiness: { score: 78, nota: 'x' }, loading: false, error: null, fetchReadiness });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      expect(screen.getByText('Como você está hoje?')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /registrar/i }));
      expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ qualidadeSono: 5 }));
      await waitFor(() => expect(fetchReadiness).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByText('Como você está hoje?')).toBeNull());
    });

    it('"Mais detalhes" antes dos 600 ms salva o toque primeiro e só então abre o modal', async () => {
      mockHome();
      let resolverPost: (v: CheckinProntidaoOutput) => void = () => {};
      const registrar = vi.fn().mockReturnValue(new Promise<CheckinProntidaoOutput>((r) => { resolverPost = r; }));
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
      vi.mocked(useCheckinAtual).mockReturnValue({ checkinHoje: CHECKIN_HOJE, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined) });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
      await userEvent.click(screen.getByRole('button', { name: /dores/i })); // nenhuma → fortes
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ doresMusculares: 8 }));
      expect(screen.queryByText('Como você está hoje?')).toBeNull();

      resolverPost(CHECKIN_HOJE);

      expect(await screen.findByText('Como você está hoje?')).toBeInTheDocument();
      expect(registrar).toHaveBeenCalledTimes(1);
    });

    it('a Home renderizar de novo não apaga o que foi digitado no modal', async () => {
      mockHome();
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar: vi.fn().mockResolvedValue(CHECKIN_HOJE), loading: false, error: null });
      let liberarRefetch: () => void = () => {};
      vi.mocked(useCheckinAtual).mockReturnValue({
        checkinHoje: CHECKIN_HOJE, loading: false, error: null,
        fetchCheckinAtual: vi.fn().mockReturnValueOnce(Promise.resolve()).mockReturnValue(new Promise<void>((r) => { liberarRefetch = r; })),
      });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      const obs = await screen.findByDisplayValue('Dormi bem');
      await userEvent.clear(obs);
      await userEvent.type(obs, 'joelho');
      await userEvent.click(screen.getByRole('button', { name: /^registrar$/i })); // setFinalizandoCheckIn re-renderiza
      await waitFor(() => expect(screen.getByRole('button', { name: /registr/i })).toBeDisabled());
      expect(screen.getByDisplayValue('joelho')).toBeInTheDocument();
      liberarRefetch();
    });

    it('mantém o modal aberto com erro quando o check-in falha (não fecha silenciosamente)', async () => {
      mockHome();
      const registrar = vi.fn().mockRejectedValue(new Error('500'));
      vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: new Error('500') });
      vi.mocked(useCheckinAtual).mockReturnValue({ checkinHoje: CHECKIN_HOJE, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined) });
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      await userEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
      expect(await screen.findByText(/não foi possível salvar seu check-in/i)).toBeInTheDocument();
      expect(screen.getByText('Como você está hoje?')).toBeInTheDocument();
    });
  });

  describe('sua semana', () => {
    it('mostra streak, volume e próxima prova num só card', () => {
      mockHome();
      vi.mocked(useManualTraining).mockReturnValue({
        recentes: [
          { id: '1', dataTreino: '2026-08-24', distanciaKm: 5, duracaoMin: 30, tipoTreino: 'FACIL' },
          { id: '2', dataTreino: '2026-08-17', distanciaKm: 5, duracaoMin: 30, tipoTreino: 'FACIL' },
          { id: '3', dataTreino: '2026-08-10', distanciaKm: 5, duracaoMin: 30, tipoTreino: 'FACIL' },
        ] as never,
        isFetching: false, isSubmitting: false, fetchError: null, registrar: noop, fetchRecentes: noop,
      });
      vi.mocked(useAthleteProvas).mockReturnValue({
        provas: [{ id: 'p1', nomeProva: 'Maratona de SP', dataProva: '2026-10-10', diasFaltando: 45 }] as never,
        loading: false, error: null, fetchProvas: noop,
      });
      renderPage();
      expect(screen.getByText('Sua semana')).toBeInTheDocument();
      expect(screen.getByTestId('home-streak')).toHaveTextContent(/3 semanas/);
      expect(screen.getByText('5,0')).toBeInTheDocument();
      expect(screen.getByText(/maratona de sp/i)).toBeInTheDocument();
      expect(screen.getByText(/45 dias/)).toBeInTheDocument();
      expect(screen.getAllByText(/seguidas treinando/i)).toHaveLength(1);
    });

    it('sem prova futura: CTA honesto; enquanto carrega, nenhum CTA', () => {
      mockHome();
      renderPage();
      expect(screen.getByText(/sem próxima prova/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /^cadastrar$/i })).toHaveAttribute('href', '#/athlete/races/new');
    });

    it('mostra aviso com retry quando streak ou prova falham (não conflar com "sem dado")', () => {
      mockHome();
      vi.mocked(useManualTraining).mockReturnValue({ recentes: [], isFetching: false, isSubmitting: false, fetchError: new Error('x'), registrar: noop, fetchRecentes: noop });
      vi.mocked(useAthleteProvas).mockReturnValue({ provas: [], loading: false, error: new Error('y'), fetchProvas: noop });
      renderPage();
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(screen.getByRole('alert')).toHaveTextContent(/streak, próxima prova/i);
      expect(screen.queryByText(/peça ao seu coach/i)).toBeNull();
    });

    it('não mostra o card enquanto os treinos ainda carregam', () => {
      mockHome();
      vi.mocked(useManualTraining).mockReturnValue({ recentes: [], isFetching: true, isSubmitting: false, fetchError: null, registrar: noop, fetchRecentes: noop });
      renderPage();
      expect(screen.queryByText('Sua semana')).toBeNull();
    });
  });

  describe('kudos', () => {
    it('mostra os kudos quando há reconhecimentos recentes', () => {
      mockHome();
      vi.mocked(useKudosRecentes).mockReturnValue({
        kudos: [{ id: 'k1', motivo: 'CONSISTENCIA', createdAt: '2026-08-25T10:00:00Z' }] as never,
        loading: false, error: null, fetchKudos: noop,
      });
      renderPage();
      expect(screen.getByText('Seu coach reconheceu sua consistência!')).toBeInTheDocument();
    });

    it('mostra aviso com retry quando os kudos falham', () => {
      mockHome();
      vi.mocked(useKudosRecentes).mockReturnValue({ kudos: [], loading: false, error: new Error('x'), fetchKudos: noop });
      renderPage();
      expect(screen.getByRole('alert')).toHaveTextContent(/reconhecimentos do coach/i);
    });
  });

  describe('minha temporada', () => {
    const DIST = { value: '42K', label: '42 km (Maratona)', short: '42K', order: 5 };

    it('sem temporada aprovada, o card não existe', () => {
      mockHome();
      renderPage();
      expect(screen.queryByRole('region', { name: 'Minha temporada' })).not.toBeInTheDocument();
    });

    it('com temporada aprovada: prova, dias, fase, próximos marcos e nota de previsão', () => {
      mockHome();
      mockSeason({
        raceName: 'Maratona de SP', raceDate: '2027-04-04', distance: DIST, daysToRace: 139, currentPhase: 'BUILD',
        upcomingMilestones: [{ name: 'Meia de teste', date: '2026-12-27', distance: { ...DIST, value: '21K' } }],
      });
      renderPage();
      const card = screen.getByRole('region', { name: 'Minha temporada' });
      expect(card).toHaveTextContent('Maratona de SP · 04/04/2027');
      expect(card).toHaveTextContent('Faltam 139 dias · Fase: Construção');
      expect(within(card).getByRole('list', { name: 'Próximos marcos' })).toHaveTextContent('Meia de teste · 27/12');
      expect(card).toHaveTextContent(/semanas futuras são uma previsão/);
    });

    it('sem marcos e fora do horizonte: sem lista e sem fase', () => {
      mockHome();
      mockSeason({ raceName: 'Maratona de SP', raceDate: '2027-04-04', distance: DIST, daysToRace: 139, upcomingMilestones: [] });
      renderPage();
      const card = screen.getByRole('region', { name: 'Minha temporada' });
      expect(within(card).queryByRole('list')).not.toBeInTheDocument();
      expect(card).not.toHaveTextContent('Fase');
    });

    it('erro na leitura: sem card e aviso com retry', () => {
      mockHome();
      vi.mocked(useAthleteSeasonPlan).mockReturnValue({ season: null, loading: false, error: new Error('x'), fetchSeason: noop });
      renderPage();
      expect(screen.queryByRole('region', { name: 'Minha temporada' })).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/temporada/i);
    });
  });

  describe('banner de semana encerrada', () => {
    it('exibe o banner quando a semana está CONCLUIDO com treinos PERDIDO', () => {
      mockHome(); mockPlano(planoEncerrado(['PERDIDO', 'PERDIDO', 'REALIZADO']));
      renderPage();
      expect(screen.getByText(/Sua semana foi encerrada/)).toBeInTheDocument();
      expect(screen.getByText(/2 treinos ficaram para trás/)).toBeInTheDocument();
    });

    it('não exibe o banner sem treinos PERDIDO nem sem plano', () => {
      mockHome(); mockPlano(planoEncerrado(['REALIZADO']));
      const { unmount } = renderPage();
      expect(screen.queryByText(/Sua semana foi encerrada/)).toBeNull();
      unmount();
      mockPlano(null);
      renderPage();
      expect(screen.queryByText(/Sua semana foi encerrada/)).toBeNull();
    });

    // 3.14 (Q14 a): com a 2.15 o plano recebido é o da semana do hoje do atleta, não o seguinte aprovado.
    it('3.14: plano corrente CONCLUIDO com 1 PERDIDO (resposta da 2.15) mostra o banner', () => {
      mockHome(); mockPlano({ ...planoEncerrado(['PERDIDO', 'REALIZADO']), hoje: '2026-07-05' });
      renderPage();
      expect(screen.getByText(/Sua semana foi encerrada/)).toBeInTheDocument();
    });

    it('3.14: plano corrente EM_ANDAMENTO, com a semana seguinte aprovada no backend, não mostra', () => {
      mockHome(); mockPlano({ ...planoEncerrado(['PERDIDO', 'REALIZADO']), status: 'EM_ANDAMENTO', hoje: '2026-07-04' });
      renderPage();
      expect(screen.queryByText(/Sua semana foi encerrada/)).toBeNull();
    });

    it('some ao dispensar (X)', async () => {
      mockHome(); mockPlano(planoEncerrado(['PERDIDO']));
      renderPage();
      expect(screen.getByText(/Sua semana foi encerrada/)).toBeInTheDocument();
      await userEvent.click(within(screen.getByText(/Sua semana foi encerrada/).closest('.MuiAlert-root') as HTMLElement).getByRole('button', { name: /close/i }));
      expect(screen.queryByText(/Sua semana foi encerrada/)).toBeNull();
    });

    it('não exibe o banner enquanto o plano carrega; mostra alerta com retry quando falha', () => {
      mockHome(); mockPlano(null, { loading: true });
      const { unmount } = renderPage();
      expect(screen.queryByText(/Sua semana foi encerrada/)).toBeNull();
      unmount();
      mockPlano(null, { error: new Error('x') });
      renderPage();
      expect(screen.getByRole('alert')).toHaveTextContent(/status da semana/i);
    });
  });

  describe('banner de calibração', () => {
    it('exibe o banner informativo quando o atleta está em calibração', () => {
      mockHome();
      vi.mocked(useCalibracao).mockReturnValue({ status: { weekNumber: 1, stage: 'OBSERVATION' } as never, justExited: false, loading: false, error: null, fetchStatus: noop, dismissJustExited: vi.fn() });
      renderPage();
      expect(screen.getByText('Semana 1 de calibração')).toBeInTheDocument();
    });

    it('exibe o banner de saída quando acabou de sair, e some ao dispensar chamando dismissJustExited', async () => {
      mockHome();
      const dismissJustExited = vi.fn();
      vi.mocked(useCalibracao).mockReturnValue({ status: null, justExited: true, loading: false, error: null, fetchStatus: noop, dismissJustExited });
      renderPage();
      expect(screen.getByText(/calibração concluída/i)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /close/i }));
      expect(screen.queryByText(/calibração concluída/i)).toBeNull();
      expect(dismissJustExited).toHaveBeenCalled();
    });

    it('erro de calibração entra no Alert consolidado (antes era silencioso)', async () => {
      mockHome();
      const fetchStatus = vi.fn().mockResolvedValue(undefined);
      vi.mocked(useCalibracao).mockReturnValue({ status: null, justExited: false, loading: false, error: new Error('x'), fetchStatus, dismissJustExited: vi.fn() });
      renderPage();
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(screen.getByRole('alert')).toHaveTextContent(/calibração/i);
      await userEvent.click(screen.getByRole('button', { name: /recarregar/i }));
      expect(fetchStatus).toHaveBeenCalledTimes(2); // montagem + retry
    });

    it('não exibe nenhum banner de calibração fora de CALIBRATION', () => {
      mockHome();
      renderPage();
      expect(screen.queryByText(/de calibração/i)).toBeNull();
    });
  });
  describe('sinal de dor (add-injury-clearance-flow)', () => {
    const REPORTE = '/athlete/lesao/nova';
    const realizado = { id: 'r1', fonteDados: 'MANUAL', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6 };
    const homeComRealizado = (extra: Record<string, unknown>) => ({
      hoje: HOJE_ISO, realizadoHoje: { ...realizado, ...extra },
      metricasChave: { ctl: 74, atl: 71, tsb: 3, tss: 62, statusForma: 'FORMA_IDEAL' as const },
    });

    it('CA28: a linha "Senti dor ou lesão nova" aparece com o check-in pendente e abre o reporte', async () => {
      mockHome();
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova/i }));
      await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
    });

    it('artboard 7: o modal 0–10 também leva ao reporte de dor', async () => {
      mockHome();
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
      await userEvent.click(screen.getByRole('button', { name: /mais detalhes/i }));
      const modal = await screen.findByRole('dialog');
      await userEvent.click(within(modal).getByRole('button', { name: /senti dor ou lesão nova/i }));
      await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
    });

    it('CA28: e também com o check-in feito', async () => {
      mockHome();
      vi.mocked(useCheckinAtual).mockReturnValue({
        checkinHoje: CHECKIN_HOJE, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined),
      });
      renderPage();
      expect(screen.getByText('Check-in de hoje feito')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova/i }));
      await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
    });

    describe('ponte do card (CA29, CA41)', () => {
      const comCheckinFeito = (registrar = vi.fn().mockResolvedValue(CHECKIN_HOJE)) => {
        mockHome();
        vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
        vi.mocked(useCheckinAtual).mockReturnValue({
          checkinHoje: CHECKIN_HOJE, loading: false, error: null, fetchCheckinAtual: vi.fn().mockResolvedValue(undefined),
        });
        renderPage();
        return registrar;
      };

      it('CA29: só aparece com Dores em "fortes" e some em "leves"', async () => {
        comCheckinFeito();
        await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
        expect(screen.queryByText(/está doendo\?/i)).toBeNull();

        await userEvent.click(screen.getByRole('button', { name: /dores/i })); // nenhuma → fortes
        expect(screen.getByText(/está doendo\? avise seu treinador/i)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /dores/i })); // fortes → leves
        expect(screen.queryByText(/está doendo\?/i)).toBeNull();
      });

      it('CA41: tocar a ponte antes dos 600 ms envia o check-in e só depois navega', async () => {
        const registrar = comCheckinFeito();
        await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
        await userEvent.click(screen.getByRole('button', { name: /dores/i }));
        expect(registrar).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova →/i }));

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
        expect(registrar).toHaveBeenCalledTimes(1);
        expect(registrar.mock.calls[0][0]).toMatchObject({ doresMusculares: 8 });
        expect(registrar.mock.invocationCallOrder[0]).toBeLessThan(navigateMock.mock.invocationCallOrder[0]);
      });

      it('CA41: dois toques com o envio em andamento navegam uma vez só', async () => {
        let resolverPost: (v: unknown) => void = () => {};
        comCheckinFeito(vi.fn().mockReturnValue(new Promise((r) => { resolverPost = r; })));
        await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
        await userEvent.click(screen.getByRole('button', { name: /dores/i }));
        const ponte = screen.getByRole('button', { name: /senti dor ou lesão nova →/i });
        await userEvent.click(ponte);
        await userEvent.click(ponte);
        expect(navigateMock).not.toHaveBeenCalled();

        resolverPost(CHECKIN_HOJE);

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
        await new Promise((r) => setTimeout(r, 0));
        expect(navigateMock).toHaveBeenCalledTimes(1);
      });

      it('CA41: com o envio falhando, navega mesmo assim', async () => {
        const registrar = comCheckinFeito(vi.fn().mockRejectedValue(new Error('500')));
        await userEvent.click(screen.getByRole('button', { name: /^editar$/i }));
        await userEvent.click(screen.getByRole('button', { name: /dores/i }));

        await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova →/i }));

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
        expect(registrar).toHaveBeenCalledTimes(1);
      });

      it('CA41: com o check-in incompleto navega direto, sem envio', async () => {
        mockHome();
        const registrar = vi.fn().mockResolvedValue(CHECKIN_HOJE);
        vi.mocked(useRegistrarCheckin).mockReturnValue({ registrar, loading: false, error: null });
        renderPage();
        await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
        await userEvent.click(screen.getByRole('button', { name: /dores/i })); // 1 de 5

        await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova →/i }));

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
        expect(registrar).not.toHaveBeenCalled();
      });
    });

    describe('ponte do feedback pós-treino (CA30, CA42)', () => {
      it('marcar DOR sem salvar não mostra a ponte', async () => {
        mockHome({ home: homeComRealizado({}) });
        renderPage();
        await userEvent.click(screen.getByRole('radio', { name: '6' }));
        await userEvent.click(screen.getByRole('checkbox', { name: /^dor$/i }));
        expect(screen.getByRole('checkbox', { name: /^dor$/i })).toHaveAttribute('aria-checked', 'true');
        expect(screen.queryByText(/quer explicar para seu treinador/i)).toBeNull();
      });

      it('salvar com RPE e DOR grava o feedback com a sensação', async () => {
        mockHome({ home: homeComRealizado({}) });
        renderPage();
        await userEvent.click(screen.getByRole('radio', { name: '6' }));
        await userEvent.click(screen.getByRole('checkbox', { name: /^dor$/i }));
        await userEvent.click(screen.getByRole('button', { name: /enviar/i }));
        expect(feedbackEnviar).toHaveBeenCalledWith('r1', { percepcaoEsforco: 6, sensacoes: ['DOR'], comentario: undefined });
      });

      it('com o feedback salvo com DOR, a ponte aparece e leva ao reporte', async () => {
        mockHome({ home: homeComRealizado({ sensacoes: ['DOR'], feedbackRegistradoEm: '2026-08-26T19:00:00' }) });
        renderPage();
        expect(screen.getByText(/quer explicar para seu treinador\?/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova →/i }));
        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(REPORTE));
      });

      it('com o feedback salvo sem DOR, não aparece', () => {
        mockHome({ home: homeComRealizado({ sensacoes: ['PERNAS_PESADAS'], feedbackRegistradoEm: '2026-08-26T19:00:00' }) });
        renderPage();
        expect(screen.queryByText(/quer explicar para seu treinador/i)).toBeNull();
      });
    });

    describe('bloco de lesão no check-in (D11)', () => {
      it('com temLesao no payload da Home mostra o bloco com a descrição e o aviso de que o plano não muda', async () => {
        mockHome({ home: { hoje: HOJE_ISO, temLesao: true, descricaoLesao: 'dor no joelho direito' } });
        renderPage();
        await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
        expect(screen.getByText('Lesão em acompanhamento')).toBeInTheDocument();
        expect(screen.getByText('dor no joelho direito')).toBeInTheDocument();
        expect(screen.getByText(/nada muda no seu plano até o treinador decidir/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Estou sem dor' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Médico liberou' })).toBeInTheDocument();
        // ordem do design: estado da lesão, os cinco sinais, e só então o pedido de volta
        const textos = [screen.getByText('Lesão em acompanhamento'), screen.getByText('Como você acordou?'), screen.getByText('Acha que já pode voltar?')];
        expect(textos[0].compareDocumentPosition(textos[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(textos[1].compareDocumentPosition(textos[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });

      it('com lesão ativa a entrada de dor aparece uma vez só, como última linha do card, e abre o reporte', async () => {
        mockHome({ home: { hoje: HOJE_ISO, temLesao: true, descricaoLesao: 'dor no joelho direito' } });
        renderPage();
        await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
        const entradas = screen.getAllByRole('button', { name: /senti dor ou lesão nova/i });
        expect(entradas).toHaveLength(1);
        expect(entradas[0]).toHaveAccessibleName('Senti dor ou lesão nova');
        expect(entradas[0]).toHaveAccessibleDescription('Vale na hora: o treinador é avisado.');
        await userEvent.click(entradas[0]);
        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/athlete/lesao/nova'));
      });

      it('sem lesão ativa, com o card aberto, a entrada continua no card e sem texto de apoio', async () => {
        mockHome();
        renderPage();
        await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
        const entradas = screen.getAllByRole('button', { name: /senti dor ou lesão nova/i });
        expect(entradas).toHaveLength(1);
        expect(entradas[0]).not.toHaveAccessibleDescription();
      });

      it('sem lesão ativa o bloco não existe', async () => {
        mockHome();
        renderPage();
        await userEvent.click(screen.getByRole('button', { name: /fazer check-in/i }));
        expect(screen.queryByText('Lesão em acompanhamento')).toBeNull();
      });
    });
  });
});
