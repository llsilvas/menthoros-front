import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Link, Typography } from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TodayHeroCard } from '../components/TodayHeroCard';
import { TodayFeedbackCard } from '../components/TodayFeedbackCard';
import { TodayCompletedCard } from '../components/TodayCompletedCard';
import { WorkoutAnalysisCard } from '../components/WorkoutAnalysisCard';
import { useAthleteWorkoutAnalysis } from '../hooks/useAthleteWorkoutAnalysis';
import { buildWorkoutAnalysisView } from '../adapters/buildWorkoutAnalysisView';
import { TodaySkippedCard } from '../components/TodaySkippedCard';
import { ReadinessCard } from '../components/ReadinessCard';
import { QuickCheckInModal } from '../components/QuickCheckInModal';
import type { QuickCheckInData } from '../components/QuickCheckInModal';
import { InlineCheckIn } from '../components/InlineCheckIn';
import { CheckInStatusRow } from '../components/CheckInStatusRow';
import { PainEntryRow } from '../components/PainEntryRow';
import { InjuryActiveBlock, InjuryReturnBlock } from '../components/InjuryActiveBlock';
import { KudosCard } from '../components/KudosCard';
import { WeekOverviewCard } from '../components/WeekOverviewCard';
import { WeekClosedBanner } from '../components/WeekClosedBanner';
import { CalibrationBanner } from '../components/CalibrationBanner';
import { OnboardingPendingBanner } from '../components/OnboardingPendingBanner';
import { buildNextWorkout, timeOfDayNow } from '../adapters/homeAdapter';
import { selectTodayState } from '../adapters/selectTodayState';
import { useAthleteFeedback } from '../hooks/useAthleteFeedback';
import type { Sensacao } from '../../../types/AthleteFeedback';
import { calcularStreakSemanas } from '../adapters/streakAdapter';
import { buildProximaProva } from '../adapters/provasAdapter';
import { buildWeekOverview } from '../adapters/buildWeekOverview';
import { selectWeekClosedInfo } from '../adapters/selectWeekClosedInfo';
import { useInlineCheckin } from '../hooks/useInlineCheckin';
import { useAggregatedFetchErrors } from '../hooks/useAggregatedFetchErrors';
import { useAthleteHome } from '../../../hooks/useAthleteHome';
import { useAthletePlan } from '../../../hooks/useAthletePlan';
import { useCalibracao } from '../../../hooks/useCalibracao';
import { useAthleteReadiness } from '../../../hooks/useAthleteReadiness';
import { useAthleteProvas } from '../../../hooks/useAthleteProvas';
import { useCheckinAtual } from '../../../hooks/useCheckinAtual';
import { useKudosRecentes } from '../../../hooks/useKudosRecentes';
import { useAthleteSeasonPlan } from '../../../hooks/useAthleteSeasonPlan';
import { SeasonCard } from '../components/SeasonCard';
import { useManualTraining } from '../../../hooks/useManualTraining';
import { useRegistrarCheckin } from '../../../hooks/useRegistrarCheckin';
import { useUserInfo } from '../../../hooks/useUserInfo';
import { useCurrentUser } from '../../../hooks/useCurrentUser';
import { surface } from '../../../theme/tokens';
import { elevation } from '../../../shared/design-tokens';
import { FAIXA_APRESENTACAO } from '../../../types/FaixaTsb';
import { ROUTES } from '../../../constants/routes';
import type { TimeOfDay } from '../../../shared/design-tokens/gradients';

const STREAK_DIAS = 30; // ~4 semanas cheias, mesma janela usada pelo KPI de volume da 9.6

const SAUDACAO: Record<TimeOfDay, string> = { morning: 'Bom dia', afternoon: 'Boa tarde', evening: 'Boa noite', night: 'Boa noite' };

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── AthleteHomePage ───────────────────────────────────────────────────────────

export default function AthleteHomePage() {
  const navigate = useNavigate();
  const { name } = useUserInfo();
  const { home, loading, error, fetchHome } = useAthleteHome();
  const { readiness, error: readinessError, fetchReadiness } = useAthleteReadiness();
  const { recentes: treinos, isFetching: treinosLoading, fetchError: treinosError, fetchRecentes: fetchTreinos } = useManualTraining(STREAK_DIAS);
  const { provas, loading: provasLoading, error: provasError, fetchProvas } = useAthleteProvas();
  const { registrar, loading: registrando, error: registrarError } = useRegistrarCheckin();
  const { checkinHoje, error: checkinAtualError, fetchCheckinAtual } = useCheckinAtual();
  const { kudos, error: kudosError, fetchKudos } = useKudosRecentes();
  const { season, error: seasonError, fetchSeason } = useAthleteSeasonPlan();
  const { plano, loading: planoLoading, error: planoError, fetchPlano } = useAthletePlan();
  const { enviar: enviarFeedback, enviando: feedbackEnviando, error: feedbackError } = useAthleteFeedback();
  const { status: calibracaoStatus, justExited: calibracaoJustExited, error: calibracaoError, fetchStatus: fetchCalibracao, dismissJustExited } = useCalibracao();
  // `onboardingConcluido` vem do `/me`. Até aqui a Home não sabia se o onboarding estava pendente —
  // e não havia caminho nenhum até ele (nem redirecionamento, nem link). Falha do `/me` não é
  // erro da Home: sem o dado, simplesmente não há banner.
  const { onboardingConcluido, fetchCurrentUser } = useCurrentUser();
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [inlineAberto, setInlineAberto] = useState(false);
  const [finalizandoCheckIn, setFinalizandoCheckIn] = useState(false);
  // Dispensa apenas na montagem corrente (reaparece ao voltar à Home) — intencional no XS;
  // persistir entre sessões (sessionStorage por semanaFim) é follow-up documentado na proposal.
  const [bannerDispensado, setBannerDispensado] = useState(false);
  const [calibracaoBannerDispensado, setCalibracaoBannerDispensado] = useState(false);
  // Consulta sempre que há realizado hoje (fix-analysis-block-reason, D2.2): o avulso importado com RPE
  // tem análise antes de qualquer "Como foi?".
  const { analysis: workoutAnalysis, status: workoutAnalysisStatus, recarregar: recarregarAnalise } =
    useAthleteWorkoutAnalysis(home?.realizadoHoje?.id ?? null);
  const workoutAnalysisView = useMemo(
    () => (workoutAnalysis ? buildWorkoutAnalysisView(workoutAnalysis) : null),
    [workoutAnalysis],
  );

  // `useCalibracao().error` entra aqui — a Home anterior não o lia e a falha era silenciosa.
  const erros = useAggregatedFetchErrors([
    { label: 'prontidão', error: readinessError, refetch: fetchReadiness },
    { label: 'check-in de hoje', error: checkinAtualError, refetch: fetchCheckinAtual },
    { label: 'streak', error: treinosError, refetch: fetchTreinos },
    { label: 'próxima prova', error: provasError, refetch: fetchProvas },
    { label: 'reconhecimentos do coach', error: kudosError, refetch: fetchKudos },
    { label: 'status da semana', error: planoError, refetch: fetchPlano },
    { label: 'calibração', error: calibracaoError, refetch: fetchCalibracao },
    { label: 'temporada', error: seasonError, refetch: fetchSeason },
  ]);

  const inline = useInlineCheckin({
    checkinHoje,
    registrar,
    onSaved: async () => {
      await fetchReadiness();
      await fetchCheckinAtual();
    },
  });

  // Toda entrada do sinal de dor descarrega o check-in agendado antes de navegar (CA41): o reporte pesa mais
  // que o check-in, então navega com sucesso ou erro do envio.
  const indoParaReporte = useRef(false);
  const irParaReporteDeDor = async () => {
    // O flush pode demorar: um segundo toque empilharia outra navegação.
    if (indoParaReporte.current) return;
    indoParaReporte.current = true;
    try {
      await inline.flush();
    } finally {
      navigate(ROUTES.ATHLETE_INJURY_NEW);
    }
  };

  // O modal parte do check-in salvo: com um toque ainda não enviado, gravaria por cima o valor antigo.
  const abrirModalDeCheckIn = async () => {
    await inline.flush();
    setCheckInOpen(true);
  };

  // Referência estável: o modal recarrega os campos quando `initialData` muda, e um objeto novo a cada render
  // apagaria o que o atleta digitou.
  const checkInInitialData = useMemo<QuickCheckInData | undefined>(() => (checkinHoje
    ? {
        qualidadeSono: checkinHoje.qualidadeSono,
        humor: checkinHoje.humor,
        doresMusculares: checkinHoje.doresMusculares,
        nivelEnergia: checkinHoje.nivelEnergia,
        estresse: checkinHoje.estresse,
        observacoes: checkinHoje.observacoes,
      }
    : undefined), [checkinHoje]);

  useEffect(() => {
    fetchHome();
    fetchReadiness();
    fetchTreinos();
    fetchProvas();
    fetchCheckinAtual();
    fetchKudos();
    fetchPlano();
    fetchCalibracao();
    fetchCurrentUser();
    fetchSeason();
  }, [fetchHome, fetchReadiness, fetchTreinos, fetchProvas, fetchCheckinAtual, fetchKudos, fetchPlano, fetchCalibracao, fetchCurrentUser, fetchSeason]);

  async function handleCheckInSubmit(data: QuickCheckInData) {
    await registrar(data);
    // `registrando` já volta a false aqui (registrar() resolveu) — mantém o botão desabilitado
    // até o modal realmente fechar, para não permitir um segundo POST nesta janela.
    setFinalizandoCheckIn(true);
    try {
      // Refetch aguardado antes de fechar — evita mostrar o score de prontidão desatualizado
      // por uma corrida entre fechar o modal e o novo dado chegar (design.md R3).
      await fetchReadiness();
      await fetchCheckinAtual();
      setCheckInOpen(false);
    } finally {
      setFinalizandoCheckIn(false);
    }
  }

  if (error) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={fetchHome}>Tentar novamente</Button>}>
          Não foi possível carregar seu resumo de hoje.
        </Alert>
      </Box>
    );
  }

  if (loading && !home) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  const hoje = new Date();
  const athleteName = name?.trim().split(/\s+/)[0] ?? 'Atleta';
  const nextWorkout = buildNextWorkout(home);
  const streak = calcularStreakSemanas(treinos);
  const proximaProva = provasLoading || provasError ? null : buildProximaProva(provas);
  const overview = buildWeekOverview({ plano, treinos, streak, proximaProva, hoje });
  const { semanaEncerrada, treinosPerdidos } = selectWeekClosedInfo(plano);
  const mostrarBannerSemana =
    !planoLoading && !planoError && semanaEncerrada && treinosPerdidos > 0 && !bannerDispensado;
  const faixa = home?.metricasChave?.statusForma;
  const formaLabel = faixa && FAIXA_APRESENTACAO[faixa] ? FAIXA_APRESENTACAO[faixa].label : null;
  const mostrarInline = inlineAberto;
  const todayState = selectTodayState(home);

  const handleFeedbackSubmit = async (input: { percepcaoEsforco: number; sensacoes: Sensacao[]; comentario?: string }) => {
    if (!home?.realizadoHoje) return;
    await enviarFeedback(home.realizadoHoje.id, input);
    recarregarAnalise();
    await fetchHome();
  };

  return (
    <Box sx={{ minHeight: '100%', bgcolor: elevation.base, p: 2, pt: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {onboardingConcluido === false && <OnboardingPendingBanner />}

      {!calibracaoBannerDispensado && (calibracaoStatus || calibracaoJustExited) && (
        <CalibrationBanner
          status={calibracaoStatus}
          justExited={calibracaoJustExited}
          onDismiss={() => {
            setCalibracaoBannerDispensado(true);
            dismissJustExited();
          }}
        />
      )}

      {mostrarBannerSemana && (
        <WeekClosedBanner
          treinosPerdidos={treinosPerdidos}
          onDismiss={() => setBannerDispensado(true)}
        />
      )}

      {erros.hasErrors && (
        <Alert
          severity="warning"
          variant="outlined"
          action={<Button color="inherit" size="small" onClick={erros.retryAll}>Recarregar</Button>}
        >
          Alguns dados não carregaram: {erros.failed.join(', ')}.
        </Alert>
      )}

      {/* Cabeçalho: data por extenso e saudação por período (D1) */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
        <Typography variant="overline" sx={{ color: surface[400] }}>
          {capitalizar(format(hoje, "EEEE, d 'de' MMMM", { locale: ptBR }))}
        </Typography>
        <Typography variant="h3">{SAUDACAO[timeOfDayNow()]}, {athleteName}</Typography>
      </Box>

      {mostrarInline ? (
        <InlineCheckIn
          selecao={inline.selecao}
          pendentes={inline.pendentes}
          salvo={inline.salvo}
          salvando={inline.salvando}
          error={inline.error}
          onSelecionar={inline.selecionar}
          onMaisDetalhes={abrirModalDeCheckIn}
          onTentarNovamente={() => { void inline.flush(); }}
          onAvisarDor={irParaReporteDeDor}
          topo={home?.temLesao ? <InjuryActiveBlock descricao={home.descricaoLesao} /> : undefined}
          rodape={home?.temLesao ? <InjuryReturnBlock /> : undefined}
          // Entrada fixa do sinal de dor: última linha do card, uma vez só (com ou sem lesão ativa).
          linhaFinal={(
            <PainEntryRow
              variante="embutida"
              onClick={irParaReporteDeDor}
              apoio={home?.temLesao ? 'Vale na hora: o treinador é avisado.' : undefined}
            />
          )}
        />
      ) : (
        <CheckInStatusRow
          feito={checkinHoje !== null}
          onFazer={() => setInlineAberto(true)}
          // Editar também abre o inline (três estados por item); o modal fica atrás de "Mais detalhes".
          onEditar={() => setInlineAberto(true)}
          // Entrada fixa do sinal de dor: segunda linha do mesmo cartão.
          onAvisarDor={irParaReporteDeDor}
        />
      )}

      {todayState === 'FEITO_SEM_FEEDBACK' && home?.realizadoHoje && (
        <TodayFeedbackCard
          realizado={home.realizadoHoje}
          onSubmit={handleFeedbackSubmit}
          submitting={feedbackEnviando}
          error={feedbackError ? 'Não foi possível salvar. Tente novamente.' : undefined}
        />
      )}

      {/* Em "aguardando relato" o próprio "Como foi?" acima já é o estado. */}
      {todayState === 'FEITO_SEM_FEEDBACK' && workoutAnalysisView && workoutAnalysisStatus !== 'aguardando_relato' && (
        <WorkoutAnalysisCard view={workoutAnalysisView} />
      )}

      {todayState === 'FEITO' && home?.realizadoHoje && (
        <TodayCompletedCard
          realizado={home.realizadoHoje}
          sensacoes={home.realizadoHoje.sensacoes as Sensacao[] | undefined}
          comentario={home.realizadoHoje.feedbackAtleta}
          analysisView={workoutAnalysisView}
          onAvisarDor={irParaReporteDeDor}
        />
      )}

      {(todayState === 'PULADO' || todayState === 'SEM_REGISTRO') && (
        <TodaySkippedCard
          motivoPulo={home?.proximoTreino?.motivoPulo}
          semRegistro={todayState === 'SEM_REGISTRO'}
          onRegister={() => navigate(ROUTES.ATHLETE_TRAINING_LOG)}
        />
      )}

      {(todayState === 'PLANEJADO' || todayState === 'DESCANSO') && (
        <TodayHeroCard
          // DESCANSO: proximoTreino pode ser dias no futuro (janela de 14 dias da Home) — não é o
          // treino de hoje, então o card não recebe conteúdo e cai no fallback "Descanso".
          nextWorkout={todayState === 'PLANEJADO' ? nextWorkout : null}
          onRegister={() => navigate(ROUTES.ATHLETE_TRAINING_LOG)}
        />
      )}

      {!readinessError && readiness?.score != null && (
        <ReadinessCard score={readiness.score} recommendation={readiness.nota} comCheckinHoje={checkinHoje !== null} />
      )}

      {!treinosLoading && !treinosError && <WeekOverviewCard overview={overview} provaConhecida={!provasLoading && !provasError} />}

      <SeasonCard season={season} />

      <KudosCard kudos={kudos} />

      {/* Forma em linguagem simples; os números (CTL/ATL/TSB) vivem no Progresso (D1) */}
      <Box data-testid="home-form" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, px: 0.5 }}>
        <Typography variant="body2" sx={{ color: surface[400] }}>
          Forma: <Box component="span" sx={{ color: surface[50], fontWeight: 600 }}>{formaLabel ?? 'sem dados ainda'}</Box>
        </Typography>
        <Link component={RouterLink} to={ROUTES.ATHLETE_PROGRESS} variant="body2" underline="hover" sx={{ fontWeight: 600, py: 0.75 }}>
          Ver progresso →
        </Link>
      </Box>

      <QuickCheckInModal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        onSubmit={handleCheckInSubmit}
        initialData={checkInInitialData}
        submitting={registrando || finalizandoCheckIn}
        error={registrarError ? 'Não foi possível salvar seu check-in. Tente novamente.' : undefined}
        onAvisarDor={irParaReporteDeDor}
      />
    </Box>
  );
}
