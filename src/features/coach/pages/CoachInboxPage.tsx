import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useOutletContext } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  Link,
  Menu,
  MenuItem,
  Tab,
  Tabs,
  TablePagination,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  CalendarMonth as CalendarMonthIcon,
  NotificationsNone as NotificationsNoneIcon,
  Search as SearchIcon,
  Sort as SortIcon,
  Timeline as TimelineIcon,
  Tune as TuneIcon,
} from '@mui/icons-material';
import { CoachDialog } from '../../../shared/components/CoachDialog';
import { DANGER_BTN_SX, GHOST_BTN_SX } from '../../../shared/components/actionButtonSx';
import { CoachAthleteAvatar } from '../components/CoachAthleteAvatar';
import { QueueRow } from '../components/QueueRow';
import { AttentionOnlyRow } from '../components/AttentionOnlyRow';
import { statusPalette } from '../components/coachInboxHelpers';
import { DiagnosisTabPanel } from '../components/panels/DiagnosisTabPanel';
import { PlanTabPanel } from '../components/panels/PlanTabPanel';
import { RacesSuggestionsTabPanel } from '../components/panels/RacesSuggestionsTabPanel';
import { SeasonTabPanel } from '../components/panels/SeasonTabPanel';
import type { InboxReturnState } from '../types/InboxReturnState';
import { useSeasonPlan } from '../hooks/useSeasonPlan';
import { useAthleteCalibration } from '../hooks/useAthleteCalibration';
import { extractStatusKey } from '../../../types/Prova';
import { useCoachDashboard } from '../../../hooks/useCoachDashboard';
import { useAthleteProfile } from '../../../hooks/useAthleteProfile';
import { useDashboardFilters } from '../hooks/useDashboardFilters';
import { usePlanReview } from '../hooks/usePlanReview';
import { ROSTER_PAGE_SIZE } from '../hooks/useDashboardFilters';
import type { SortKey } from '../hooks/useDashboardFilters';
import { elevation } from '../../../shared/design-tokens';
import { content, semantic, surface } from '../../../theme/tokens';
import { buildInboxQueue, buildSelectedAthleteFromDashboard, calcularDiasAteProva, findNextInAttention } from '../adapters/coachInboxAdapters';
import { avisoSemDado, buildAthleteKpis, buildNextRaceHeader } from '../adapters/athleteKpiAdapters';
import { AthleteKpiStrip } from '../components/AthleteKpiStrip';
import { buildInboxSummaryLine } from '../adapters/inboxSummaryKpis';
import { activeTheme } from '../../../theme/activeTheme';
import { AthleteNextRace } from '../components/AthleteNextRace';
import { resolveReviewStatus } from '../../../types/PlanoReview';
import { montarRascunhoContato, resolveActionAvailability, resolvePrimaryAction } from '../components/coachInboxHelpers';
import { PRIMARY_BTN_SX } from '../../../shared/components/actionButtonSx';
import { buildPmcDataPoints } from '../../athlete/adapters/pmcAdapter';
import { FAIXA_APRESENTACAO } from '../../../types/FaixaTsb';
import type { CoachLayoutOutletContext } from '../layout/CoachLayout';
import type { CoachAtletaResumo } from '../../../types/Coach';
import { ROUTES } from '../../../constants/routes';

type TabKey = 'diagnosis' | 'season' | 'plan' | 'races';

/** Tecla desenhada na legenda de atalhos da barra. */
const KBD_SX = {
  display: 'inline-block',
  minWidth: 16,
  px: 0.5,
  mr: 0.25,
  border: `1px solid ${content.cardBorder}`,
  borderBottomWidth: 2,
  borderRadius: '4px',
  fontFamily: activeTheme.font.mono,
  // 11px: o e2e varre todo texto visível do inbox e recusa menos que isso.
  fontSize: '0.6875rem',
  fontWeight: 700,
  color: surface[200],
  textAlign: 'center',
  lineHeight: 1.4,
} as const;

/** Botões secundários ao lado do CTA no cabeçalho do atleta: mesma altura e fonte do CTA, em neutro. */
const HEADER_SECONDARY_BTN_SX = { minHeight: 40, fontSize: '0.875rem', textTransform: 'none', color: surface[200], borderColor: content.cardBorder } as const;


const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'priority', label: 'Prioridade' },
  { key: 'adherence', label: 'Aderência' },
  { key: 'load', label: 'Carga' },
  { key: 'race', label: 'Próxima prova' },
];

const TABS: Array<{ key: TabKey; label: string; icon: ReactElement }> = [
  { key: 'diagnosis', label: 'Diagnóstico', icon: <NotificationsNoneIcon fontSize="small" /> },
  { key: 'season', label: 'Temporada', icon: <TimelineIcon fontSize="small" /> },
  { key: 'plan', label: 'Plano', icon: <TuneIcon fontSize="small" /> },
  { key: 'races', label: 'Provas & sugestões', icon: <CalendarMonthIcon fontSize="small" /> },
];


function CoachInboxPage() {
  const navigate = useNavigate();
  const {
    reviewAprovar, reviewRejeitar, reviewFetchPendentes,
    // O inbox não consumia estes dois: sem eles, o CTA não sabia que havia mutação em voo nem por
    // que a última ação falhou.
    reviewIsActing, reviewActionStatus,
    refetchQueue,
  } = useOutletContext<CoachLayoutOutletContext>();
  // Volta do ajuste da temporada (add-season-plan-adjust-v2): reabre o atleta na aba Temporada.
  const location = useLocation();
  const retorno = location.state as InboxReturnState | null;
  const [selectedId, setSelectedId] = useState<string | null>(retorno?.atletaId ?? null);
  /** Rascunho de contato exibido quando a área de transferência não está disponível. */
  const [rascunhoContato, setRascunhoContato] = useState<string | null>(null);
  const [sortMenuAnchor, setSortMenuAnchor] = useState<null | HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<TabKey>(retorno?.tab ?? 'diagnosis');
  // O state da navegação é apagado logo abaixo; a regra da aba inicial ainda precisa dele.
  const retornoInicialRef = useRef(retorno);
  /**
   * Atleta que deu "Ciente" continua no detalhe mesmo se sair da fila (filtro "Em atenção", ou
   * fixado pela fila fora da página do roster): o coach vê o resultado da própria ação em vez de
   * cair no primeiro da lista.
   */
  const [retido, setRetido] = useState<{ atletaId: string; nome: string } | null>(null);
  // Vale só até o coach escolher outro atleta — inclusive um "Ciente" que termina já com outro selecionado.
  if (retido && retido.atletaId !== selectedId) setRetido(null);
  // O estado já foi consumido acima: tirá-lo do histórico evita reabrir a aba antiga no F5 ou no voltar.
  useEffect(() => {
    if (retorno) navigate(location.pathname, { replace: true, state: null });
  }, [retorno, navigate, location.pathname]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const {
    dashboard,
    loading: dashboardLoading,
    error: dashboardError,
    fetchDashboard,
  } = useCoachDashboard();
  const dashboardRoster = dashboard?.roster.items ?? [];
  const {
    profile: rawSelectedProfile,
    isLoading: rawProfileLoading,
    error: profileError,
    fetchProfile: fetchSelectedProfile,
  } = useAthleteProfile(selectedId ?? dashboardRoster[0]?.atletaId);

  // `?? []` cria um array novo a cada render, o que anularia os memos que dependem dele.
  const dashboardAttentionQueue = useMemo(() => dashboard?.attentionQueue ?? [], [dashboard?.attentionQueue]);
  const rosterItems = dashboardRoster;
  const dashboardRosterPage = dashboard?.roster ?? null;
  const rosterTotal = dashboardRosterPage?.totalElements ?? 0;
  const rosterPageCount = dashboardRosterPage?.totalPages ?? 0;
  const selectedRosterItem = useMemo(() => {
    const noRoster = rosterItems.find((athlete) => athlete.atletaId === selectedId);
    if (noRoster) return noRoster;

    // Atleta fixado pela fila de atenção: não está na página do roster, então não há resumo. O
    // painel é montado a partir do perfil real (`useAthleteProfile` busca por `selectedId`), que é
    // a fonte de tudo que ele exibe; este objeto só carrega identidade e severidade.
    const emAtencao = dashboardAttentionQueue.find((item) => item.atletaId === selectedId);
    if (emAtencao) {
      return {
        atletaId: emAtencao.atletaId,
        nome: emAtencao.athleteName,
        status: emAtencao.severity === 'MEDIA' ? 'warning' : 'danger',
        weeklyVolume: 0,
        // Desconhecido, não "false" de verdade — este objeto não vem do roster, que é a única
        // fonte real do campo. Se algo aqui vier a ler hasPendingSuggestion, precisa buscar do
        // roster/perfil em vez de confiar neste valor.
        hasPendingSuggestion: false,
      } satisfies CoachAtletaResumo;
    }

    if (retido && retido.atletaId === selectedId) {
      // Saiu do roster visível e da fila: só a identidade é conhecida, o resto vem do perfil.
      return {
        atletaId: retido.atletaId,
        nome: retido.nome,
        status: 'active',
        weeklyVolume: 0,
        hasPendingSuggestion: false,
      } satisfies CoachAtletaResumo;
    }

    return rosterItems[0] ?? null;
  }, [dashboardAttentionQueue, rosterItems, selectedId, retido]);
  // Defesa em profundidade: o hook já descarta resposta obsoleta, mas o painel combina roster e
  // perfil, e os dois só podem se juntar se forem do mesmo atleta. Perfil de outro atleta conta como
  // detalhe ainda a caminho — `selected` segue montado pelo roster, onde vivem erro e retry.
  const selectedProfile =
    rawSelectedProfile && rawSelectedProfile.atletaId === selectedRosterItem?.atletaId ? rawSelectedProfile : null;
  const profileDeOutroAtleta = rawSelectedProfile !== null && selectedProfile === null;
  const profileLoading = rawProfileLoading || profileDeOutroAtleta;
  const selected = useMemo(() => {
    if (!selectedRosterItem) return null;
    return buildSelectedAthleteFromDashboard(selectedRosterItem, selectedProfile);
  }, [selectedProfile, selectedRosterItem]);
  const season = useSeasonPlan(selectedRosterItem?.atletaId);
  const abrirAjusteDaTemporada = async () => {
    const atletaId = selectedRosterItem?.atletaId;
    const draftId = await season.adjust();
    if (atletaId && draftId) navigate(`/coach/athletes/${atletaId}/season/${draftId}/adjust`);
  };
  const { status: calibration } = useAthleteCalibration(season.disabled ? undefined : selectedRosterItem?.atletaId);
  const hasTargetRace = useMemo(() => {
    const provas = selectedProfile?.provas ?? (selectedProfile?.proximaProva ? [selectedProfile.proximaProva] : []);
    return provas.some((p) => p.provaAlvo && extractStatusKey(p.statusProva) !== 'CANCELADA');
  }, [selectedProfile]);
  // Flag desligada no backend: a aba some e quem estava nela volta ao Diagnóstico.
  const visibleTabs = season.disabled ? TABS.filter((t) => t.key !== 'season') : TABS;
  const currentTab: TabKey = season.disabled && activeTab === 'season' ? 'diagnosis' : activeTab;
  // Série PMC (CTL/ATL/TSB) do atleta selecionado — já vem no perfil agregado, sem fetch extra.
  const selectedPmc = useMemo(() => buildPmcDataPoints(selectedProfile?.pmc ?? []), [selectedProfile?.pmc]);
  const {
    search,
    dashboardPage,
    setDashboardPage,
    dashboardStatus,
    sortBy,
    currentSortLabel,
    reloadDashboard,
    handleSearchChange,
    handleDashboardStatusChange,
    handleSortChange,
    handleRosterPageChange,
    resetFilters,
  } = useDashboardFilters({ fetchDashboard });

  /**
   * Lista principal = roster da página + atletas em atenção fixados no topo.
   *
   * O roster é paginado em 10 e a fila de atenção não; sem fixar, um atleta em alerta na página 2
   * some da tela — que existe justamente para mostrar quem precisa de atenção. Ver
   * `buildInboxQueue`, cujos testes cobrem paginação, filtro e deduplicação.
   */
  const inboxQueue = useMemo(
    () => buildInboxQueue(
      dashboardRosterPage ?? { items: [], page: 0, size: 0, totalElements: 0, totalPages: 0 },
      dashboardAttentionQueue,
      { status: dashboardStatus, search },
    ),
    [dashboardAttentionQueue, dashboardRosterPage, dashboardStatus, search],
  );

  /**
   * Estado da coluna da lista. Derivado, não inferido no JSX: "sem linhas" tem quatro causas com
   * saídas diferentes, e um `length === 0` no meio da renderização colapsava todas numa só.
   */
  const estadoDaLista: 'carregando' | 'erro' | 'vazio-atencao' | 'vazio-filtrado' | 'vazio' | 'conteudo' = (() => {
    if (inboxQueue.rows.length > 0) return 'conteudo';
    if (dashboardLoading) return 'carregando';
    if (dashboardError) return 'erro';
    // Fila vazia é boa notícia, não "ajuste o filtro".
    if (dashboardStatus === 'attention' && !search.trim()) return 'vazio-atencao';
    return dashboardStatus !== 'all' || search.trim() ? 'vazio-filtrado' : 'vazio';
  })();


  // Forma atual: consome a faixa resolvida pelo backend (sem recomputar limiar).
  // FAIXA_APRESENTACAO cobre as 9 faixas do contrato; faixa fora do mapa cai em
  // null e a UI exibe '—' (degrada sem quebrar).
  const currentFormDisplay = selected?.quickStats.statusForma ? FAIXA_APRESENTACAO[selected.quickStats.statusForma] : null;
  // Aderência, Carga, Forma e ACWR já formatados (valor, base, tom, selo). O roster só entra na
  // aderência enquanto o perfil não carregou — com perfil, o número sai da janela das barras.
  const athleteKpis = selected
    ? buildAthleteKpis(selected, currentFormDisplay, selectedProfile ? null : selectedRosterItem?.aderenciaPercentual ?? null)
    : [];
  // Só com perfil carregado: durante o carregamento e em erro a ausência de prova e a de treinos
  // ainda não se sabem (a linha do roster tem `hasWindowData: false` fixo).
  const perfilPronto = selectedProfile !== null && !profileLoading && !profileError;
  const nextRaceHeader = perfilPronto
    ? buildNextRaceHeader(selected?.raceCalendar[0] ?? null, calcularDiasAteProva(selectedProfile, new Date()))
    : null;
  const kpiAviso = perfilPronto && selected ? avisoSemDado(selected) : null;

  // A seleção acompanha a lista COMPOSTA, não só o roster: um atleta fixado pela fila de atenção
  // não está em `rosterItems`, e comparar com ele revertia a seleção para o primeiro do roster no
  // mesmo clique — o coach clicava no atleta em alerta e abria o detalhe de outro.
  useEffect(() => {
    const selecaoRetida = selectedId !== null && retido?.atletaId === selectedId;
    if (inboxQueue.rows.length === 0) {
      // Fila ainda carregando (ex.: volta do ajuste da temporada): não apaga a seleção vinda da navegação.
      if (!dashboardLoading && !selecaoRetida) setSelectedId(null);
      return;
    }
    if (!selectedId || (!selecaoRetida && !inboxQueue.rows.some((linha) => linha.atletaId === selectedId))) {
      setSelectedId(inboxQueue.rows[0].atletaId);
    }
  }, [inboxQueue.rows, selectedId, dashboardLoading, retido]);

  useEffect(() => {
    const maxPage = Math.max(0, rosterPageCount - 1);
    if (dashboardPage > maxPage) {
      setDashboardPage(maxPage);
    }
  }, [dashboardPage, rosterPageCount, setDashboardPage]);

  const dashboardSummary = dashboard?.summary ?? null;
  // A fila completa, não o `emAtencao` do resumo: já chegaram diferentes na mesma resposta.
  const summaryLine = buildInboxSummaryLine({
    totalAtletas: dashboardSummary?.kpis.totalAtletas ?? 0,
    ativos: dashboardSummary?.kpis.ativos ?? 0,
    emAtencao: dashboardAttentionQueue.length,
    treinosPlanejadosSemana: dashboardSummary?.kpis.treinosPlanejadosSemana ?? 0,
    generatedAt: dashboard?.generatedAt ?? null,
  });

  // Mesma correção do card da lista: o chip mostra `statusLabel`, então a cor tem de vir do MESMO
  // status. Vinha de `paletteForDecision(selected.decision)` — e `decision` é `'PENDING'` fixo no
  // roster, então o chip saía âmbar mesmo para atleta ativo, contradizendo o próprio texto.
  const selectedPalette = statusPalette(selected?.status ?? 'active');
  const rosterHeaderLabel = rosterTotal > 0 ? `${dashboardPage + 1}/${rosterPageCount}` : '0/0';
  const selectedPlanId = selectedProfile?.planoVigente?.planoId ?? null;
  const selectedReviewStatus = selectedProfile?.planoVigente?.reviewStatus ?? null;

  const {
    rejectDialogOpen,
    rejectReason,
    setRejectReason,
    handleApprovePlan,
    openRejectDialog,
    closeRejectDialog,
    handleRejectPlan,
  } = usePlanReview({
    selectedPlanId,
    reviewAprovar,
    reviewRejeitar,
    reviewFetchPendentes,
    reloadDashboard,
    fetchSelectedProfile,
  });


  /** Sinal do atleta selecionado, se ele estiver na fila de atenção. */
  /** Item bruto da fila de atenção do selecionado — o painel precisa de `evidence`/`explanation`. */
  const selectedAttentionItem = useMemo(
    () => dashboardAttentionQueue.find((item) => item.atletaId === selectedId) ?? null,
    [dashboardAttentionQueue, selectedId],
  );

  const selectedAttention = useMemo(
    () => inboxQueue.rows.find((linha) => linha.atletaId === selectedId)?.attention ?? null,
    [inboxQueue.rows, selectedId],
  );

  // Fluxo de triagem: o próximo com sinal entre as linhas visíveis (inbox-proximo-em-atencao).
  const proximoEmAtencao = useMemo(() => findNextInAttention(inboxQueue.rows, selectedId), [inboxQueue.rows, selectedId]);

  /**
   * Aba inicial por atleta: prova pendente abre direto onde está o "Ciente". Só reage à troca de
   * atleta — recarga da fila ou ciência não podem desfazer a aba que o coach escolheu.
   */
  const abaAplicadaParaRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || abaAplicadaParaRef.current === selectedId || inboxQueue.rows.length === 0) return;
    const primeiraSelecao = abaAplicadaParaRef.current === null;
    abaAplicadaParaRef.current = selectedId;
    const retornoInicial = retornoInicialRef.current;
    if (primeiraSelecao && retornoInicial?.tab && retornoInicial.atletaId === selectedId) return;
    setActiveTab(selectedAttention?.reason === 'PROVA_ATLETA' ? 'races' : 'diagnosis');
  }, [selectedId, selectedAttention, inboxQueue.rows.length]);

  // A fila da inbox vem do dashboard; a do layout só alimenta o badge do shell. As duas mudam com a ciência.
  function handleCienteRegistrado(atletaId: string) {
    if (selected?.id === atletaId) setRetido({ atletaId, nome: selected.name });
    reloadDashboard();
    void refetchQueue?.();
  }
  const detalheRef = useRef<HTMLDivElement | null>(null);
  const irParaProximoEmAtencao = useCallback(() => {
    if (!proximoEmAtencao) return;
    setSelectedId(proximoEmAtencao.atletaId);
    // O link fica no fim do Diagnóstico: sem isto, o próximo abre rolado até o fim e o sinal
    // dele (no topo) fica fora da tela.
    if (detalheRef.current) detalheRef.current.scrollTop = 0;
  }, [proximoEmAtencao]);

  // Tecla N = próximo em atenção. Guardas: modificadores (Ctrl/Cmd+N é do navegador), repetição,
  // composição, evento já tratado, campos de texto (inclusive por role e contenteditable
  // herdado) e qualquer overlay aberto (modal, menu, listbox).
  useEffect(() => {
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key !== 'n' && event.key !== 'N') return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing || event.defaultPrevented) return;
      const origem = event.composedPath()[0];
      const alvo = origem instanceof Element ? origem : null;
      if (alvo?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]')) return;
      if (document.querySelector('[aria-modal="true"], [role="menu"], [role="listbox"]')) return;
      irParaProximoEmAtencao();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [irParaProximoEmAtencao]);

  // ↑/↓ com foco numa linha: foco e seleção vão para a vizinha renderizada; nas bordas nada.
  const aoNavegarNaLista = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const origem = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-inbox-linha]') : null;
    if (!origem) return;
    const linhas = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-inbox-linha]'));
    const alvo = linhas[linhas.indexOf(origem) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (!alvo) return;
    event.preventDefault();
    alvo.focus();
    setSelectedId(alvo.dataset.inboxLinha!);
  }, []);

  const primaryAction = useMemo(
    () => resolvePrimaryAction({
      planReviewStatus: selectedReviewStatus ? resolveReviewStatus(selectedReviewStatus) : null,
      planId: selectedPlanId,
      attention: selectedAttention,
    }),
    [selectedAttention, selectedPlanId, selectedReviewStatus],
  );

  const actionAvailability = resolveActionAvailability({
    acting: reviewIsActing,
    lastErrorStatus: reviewActionStatus,
  });

  const acionarContato = useCallback(async () => {
    if (!selected) return;
    const rascunho = montarRascunhoContato(selected.name, selectedAttention);
    try {
      await navigator.clipboard.writeText(rascunho);
      setFeedback('Rascunho copiado. Cole no seu canal de conversa com o atleta.');
    } catch {
      // Clipboard falha em contexto não-seguro e quando o usuário nega permissão. Sem este ramo, o
      // botão trocaria um stub silencioso por outro.
      setRascunhoContato(rascunho);
    }
  }, [selected, selectedAttention]);

  const acionarCta = useCallback(() => {
    if (primaryAction.kind === 'aprovar-plano') return void handleApprovePlan();
    if (primaryAction.kind === 'contatar-atleta') return void acionarContato();
    setActiveTab('plan');
  }, [acionarContato, handleApprovePlan, primaryAction.kind]);

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', bgcolor: elevation.base }}>
      {/*
        Barra única: título, resumo em linha e busca. Eyebrow, descrição e a faixa de quatro KPIs
        somavam ~136px antes do primeiro atleta (crítica de design, 2026-11-07); só "em atenção"
        é triagem, e cabe numa linha.
      */}
      <Box
        component="header"
        data-testid="inbox-barra"
        sx={{
          px: { xs: 2, md: 3 },
          // 40px do campo de busca + 12px: 53px com a borda. O e2e cobra ≤ 56.
          py: 0.75,
          minHeight: 52,
          boxSizing: 'border-box',
          borderBottom: `1px solid ${content.divider}`,
          display: 'flex',
          alignItems: 'center',
          gap: { xs: 1, md: 2 },
          flexWrap: 'wrap',
        }}
      >
        {/* 17px: o nome do atleta selecionado é o maior texto da tela, e o e2e cobra isso. */}
        <Typography
          component="h1"
          data-testid="inbox-titulo"
          sx={{ fontSize: '1.0625rem', fontWeight: 800, color: surface[50], lineHeight: 1.2, m: 0 }}
        >
          Inbox
        </Typography>
        <Box
          data-testid="inbox-resumo"
          sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, md: 1.75 }, flexWrap: 'wrap', minWidth: 0, fontSize: '0.78rem', color: surface[400] }}
        >
          {summaryLine.map((seg) => {
            const aviso = seg.tone === 'warning';
            return (
              <Typography
                key={seg.key}
                component="span"
                data-testid={`inbox-resumo-${seg.key}`}
                title={seg.title}
                sx={{
                  fontSize: 'inherit',
                  whiteSpace: 'nowrap',
                  color: aviso ? semantic.warning[500] : 'inherit',
                  fontWeight: aviso ? 700 : 400,
                  // Contexto, não triagem: entre 900 e 1200px a barra não tem lugar para ele.
                  display: seg.key === 'treinos' ? { xs: 'none', lg: 'inline' } : 'inline',
                }}
              >
                {seg.prefix ? `${seg.prefix} ` : ''}
                <Box component="span" sx={{ fontFamily: activeTheme.font.mono, fontWeight: 700, color: aviso ? 'inherit' : surface[50] }}>{seg.value}</Box>
                {seg.suffix ? ` ${seg.suffix}` : ''}
              </Typography>
            );
          })}
        </Box>

        {/* Legenda dos atalhos: só onde a barra tem espaço. */}
        <Typography
          data-testid="inbox-atalhos"
          sx={{ display: { xs: 'none', lg: 'inline' }, ml: 'auto', fontSize: '0.72rem', color: surface[400], whiteSpace: 'nowrap' }}
        >
          <Box component="kbd" sx={KBD_SX}>↑</Box><Box component="kbd" sx={KBD_SX}>↓</Box> atleta · <Box component="kbd" sx={KBD_SX}>N</Box> próximo em atenção
        </Typography>
      </Box>

      {/*
        Loading e erro do dashboard viviam dentro do card removido. Sem eles, uma falha de carga
        deixaria a tela com números velhos e nenhuma indicação — pior que a coluna que saiu.
      */}
      {dashboardError ? (
        <Alert
          severity="warning"
          sx={{ mb: 1, color: surface[50], '& .MuiAlert-icon': { color: semantic.warning[500] } }}
          action={
            <Button size="small" onClick={reloadDashboard} sx={{ textTransform: 'none' }}>
              Tentar de novo
            </Button>
          }
        >
          Não foi possível carregar o dashboard agregado. Mantendo a tela funcional com os dados locais.
        </Alert>
      ) : null}
      {dashboardLoading ? <LinearProgress sx={{ mb: 1 }} /> : null}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            // Duas colunas: lista + detalhe. A terceira existia para os previews removidos, e
            // devolvê-la ao painel do atleta é o ponto — ele é o conteúdo, o resto era chrome.
            //
            // Lado a lado já a partir de `md` (900px), não só de `lg`: num notebook de 13" ou num
            // Full HD com escala de 125%, a largura CSS fica em 1024–1199px — e nesse intervalo a
            // coluna única empilhava lista e detalhe dentro de um container sem rolagem vertical,
            // deixando o detalhe do atleta cortado. A lista cede largura (260–300px) para o
            // detalhe, que é o conteúdo.
            md: 'minmax(260px, 300px) minmax(0, 1fr)',
            lg: 'minmax(300px, 360px) minmax(0, 1fr)',
            xl: 'minmax(340px, 400px) minmax(0, 1fr)',
          },
          '@media (min-width: 1800px)': {
            gridTemplateColumns: 'minmax(380px, 440px) minmax(0, 1fr)',
          },
          overflowX: 'auto',
          // Em coluna única (< md) a página rola: esconder o overflow aqui era o que tornava o
          // detalhe inalcançável.
          overflowY: { xs: 'auto', md: 'hidden' },
        }}
      >
        <Box
          sx={{
            minHeight: 0,
            borderRight: { md: `1px solid ${surface[0]}22` },
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/*
            Header da coluna: busca, filtro e ordenação JUNTO do que eles afetam — a busca estava
            na barra do topo. O filtro é segmentado (Todos · Em atenção · Pausados) e a ordenação
            é um ícone com menu: dois chips iguais, um de filtro e um de ordenação, liam como dois
            filtros ativos. "Em atenção" é a fila inteira, sem paginação.
          */}
          <Box
            data-testid="inbox-lista-header"
            sx={{ px: 1.5, pt: 1.25, pb: 1, borderBottom: `1px solid ${content.divider}`, display: 'flex', flexDirection: 'column', gap: 1 }}
          >
            <TextField
              size="small"
              fullWidth
              value={search}
              onChange={handleSearchChange}
              // A busca vai para `q` do dashboard, que filtra o roster por nome — prometer treino e
              // prova era contrato que a tela não cumpre.
              placeholder="Buscar atleta..."
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ToggleButtonGroup
                exclusive
                size="small"
                aria-label="Filtrar lista"
                // `status=active|warning|danger` (URLs antigas) não têm segmento: nada fica
                // marcado, e "Todos" limpa — marcar "Todos" esconderia um filtro ativo.
                value={dashboardStatus === 'attention' || dashboardStatus === 'paused' || dashboardStatus === 'all' ? dashboardStatus : null}
                onChange={(_, valor: string | null) => {
                  if (valor) handleDashboardStatusChange({ target: { value: valor } });
                }}
                sx={{
                  '& .MuiToggleButton-root': {
                    textTransform: 'none',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    px: 1.1,
                    py: 0.4,
                    color: surface[400],
                    borderColor: content.cardBorder,
                    '&.Mui-selected': { color: surface[50], bgcolor: `${surface[0]}14` },
                  },
                }}
              >
                <ToggleButton value="all">
                  Todos <Box component="span" sx={{ ml: 0.5, fontFamily: activeTheme.font.mono }}>{rosterTotal}</Box>
                </ToggleButton>
                <ToggleButton value="attention">
                  Em atenção <Box component="span" sx={{ ml: 0.5, fontFamily: activeTheme.font.mono, color: dashboardAttentionQueue.length > 0 ? semantic.warning[500] : 'inherit' }}>{dashboardAttentionQueue.length}</Box>
                </ToggleButton>
                <ToggleButton value="paused">Pausados</ToggleButton>
              </ToggleButtonGroup>
              <IconButton
                size="small"
                aria-label="Ordenar lista"
                title={`Ordenar: ${currentSortLabel}`}
                onClick={(e) => setSortMenuAnchor(e.currentTarget)}
                sx={{ ml: 'auto', color: sortBy === 'priority' ? surface[400] : surface[50] }}
              >
                <SortIcon fontSize="small" />
              </IconButton>
            </Box>
            <Typography data-testid="inbox-lista-contagem" sx={{ fontSize: '0.72rem', color: surface[400] }} noWrap>
              {dashboardStatus === 'attention'
                ? `${inboxQueue.rows.length} em atenção`
                : `${rosterItems.length} de ${rosterTotal} · página ${rosterHeaderLabel}`}
            </Typography>

            <Menu anchorEl={sortMenuAnchor} open={Boolean(sortMenuAnchor)} onClose={() => setSortMenuAnchor(null)}>
              {SORT_OPTIONS.map((option) => (
                <MenuItem
                  key={option.key}
                  selected={option.key === sortBy}
                  onClick={() => {
                    handleSortChange({ target: { value: option.key } });
                    setSortMenuAnchor(null);
                  }}
                >
                  {option.label}
                </MenuItem>
              ))}
              {dashboardStatus !== 'all' || search ? (
                <MenuItem
                  onClick={() => {
                    resetFilters();
                    setSortMenuAnchor(null);
                  }}
                >
                  Limpar filtros
                </MenuItem>
              ) : null}
            </Menu>
          </Box>

          <Box
            data-testid="inbox-lista"
            onKeyDown={aoNavegarNaLista}
            sx={{
              flex: 1,
              overflowY: 'auto',
              p: 1.25,
              display: 'flex',
              flexDirection: 'column',
              gap: 0.75,
            }}
          >
            {inboxQueue.hiddenAttentionCount > 0 ? (
              <Typography
                sx={{ fontSize: '0.72rem', color: semantic.warning[500], px: 0.5, pb: 0.5 }}
              >
                {inboxQueue.hiddenAttentionCount} atleta
                {inboxQueue.hiddenAttentionCount !== 1 ? 's' : ''} em atenção fora do filtro atual
              </Typography>
            ) : null}
            {/*
              Cinco estados distintos, porque três deles produziam a MESMA tela antes: durante o
              carregamento e depois de uma falha, a lista dizia "Nenhum atleta carregado" — afirmando
              ausência sem saber. E vazio-por-filtro pedia ação oposta a vazio-de-verdade: limpar o
              filtro vs. cadastrar atleta.
            */}
            {estadoDaLista === 'carregando' ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <CircularProgress size={22} />
                <Typography sx={{ color: surface[400], mt: 1.5, fontSize: '0.875rem' }}>
                  Carregando atletas…
                </Typography>
              </Box>
            ) : estadoDaLista === 'erro' ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                {/*
                  Sem botão de retry aqui: o alerta no topo da tela já oferece "Tentar de novo" para
                  a mesma requisição. Dois botões idênticos fazem o coach se perguntar se fazem
                  coisas diferentes.
                */}
                <Typography sx={{ color: surface[200], fontSize: '0.875rem' }}>
                  Não foi possível carregar a lista de atletas.
                </Typography>
              </Box>
            ) : estadoDaLista === 'vazio-atencao' ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography sx={{ color: surface[200], fontSize: '0.875rem' }}>
                  Ninguém em atenção agora.
                </Typography>
                <Button size="small" onClick={() => handleDashboardStatusChange({ target: { value: 'all' } })} sx={{ mt: 1, textTransform: 'none' }}>
                  Ver todos
                </Button>
              </Box>
            ) : estadoDaLista === 'vazio-filtrado' ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography sx={{ color: surface[200], fontSize: '0.875rem' }}>
                  Nenhum atleta com este filtro.
                </Typography>
                <Button size="small" onClick={resetFilters} sx={{ mt: 1, textTransform: 'none' }}>
                  Limpar filtros
                </Button>
              </Box>
            ) : estadoDaLista === 'vazio' ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography sx={{ color: surface[200], fontSize: '0.875rem' }}>
                  Nenhum atleta cadastrado ainda.
                </Typography>
                <Button
                  size="small"
                  onClick={() => navigate(ROUTES.COACH_ATHLETES)}
                  sx={{ mt: 1, textTransform: 'none' }}
                >
                  Cadastrar atleta
                </Button>
              </Box>
            ) : (
              inboxQueue.rows.map((linha) => (
                linha.source === 'attention-only' ? (
                  <AttentionOnlyRow
                    key={linha.atletaId}
                    atletaId={linha.atletaId}
                    athleteName={linha.athleteName}
                    contexto={linha.contexto}
                    selected={linha.atletaId === selectedId}
                    onClick={() => setSelectedId(linha.atletaId)}
                  />
                ) : (
                  <QueueRow
                    key={linha.atletaId}
                    athlete={linha.row}
                    contexto={linha.contexto}
                    selected={linha.atletaId === selectedId}
                    onClick={() => setSelectedId(linha.atletaId)}
                  />
                )
              ))
            )}
          </Box>
          {/* Só com mais de uma página: com uma, repetia o "10 de 10 · página 1/1" do header. */}
          {dashboardStatus !== 'attention' && rosterPageCount > 1 ? (
            <Box sx={{ borderTop: `1px solid ${content.divider}`, backgroundColor: `${surface[0]}08` }}>
              <TablePagination
                component="div"
                count={rosterTotal}
                page={dashboardPage}
                onPageChange={handleRosterPageChange}
                rowsPerPage={ROSTER_PAGE_SIZE}
                rowsPerPageOptions={[ROSTER_PAGE_SIZE]}
                labelRowsPerPage="Itens por página"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                getItemAriaLabel={(tipo) => (tipo === 'next' ? 'Próxima página' : 'Página anterior')}
                sx={{
                  color: surface[400],
                  '& .MuiTablePagination-toolbar': { minHeight: 44, px: 1 },
                  '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': { fontSize: '0.75rem' },
                }}
              />
            </Box>
          ) : null}
        </Box>

        <Box
          sx={{
            minHeight: 0,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {selected ? (
            <>
              <Box
                sx={{
                  px: { xs: 1.15, sm: 1.3, lg: 1.5, xl: 2 },
                  py: { xs: 0.95, sm: 1.05, lg: 1.2, xl: 1.65 },
                  minHeight: { lg: 82, xl: 90 },
                  boxSizing: 'border-box',
                  borderBottom: `1px solid ${content.divider}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: { xs: 1, sm: 1.15, lg: 1.4, xl: 2 },
                  flexWrap: 'wrap',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, sm: 0.9, lg: 1.05, xl: 1.35 }, minWidth: 0 }}>
                  <CoachAthleteAvatar athlete={{ id: selected.id, name: selected.name }} size="md" status={selected.segment === 'drop' ? 'alert' : selected.segment === 'attention' ? 'warning' : 'synced'} />
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography data-testid="inbox-nome-atleta" sx={{ fontSize: { xs: '1.25rem', sm: '1.4rem', lg: '1.5rem', xl: '1.55rem' }, fontWeight: 800, color: surface[50], lineHeight: 1.05 }}>
                        {selected.name}
                      </Typography>
                      <Chip
                        size="small"
                        label={selected.statusLabel}
                        sx={{
                          fontSize: { xs: '0.6875rem', sm: '0.6875rem', lg: '0.6875rem', xl: '0.6875rem' },
                          fontWeight: 700,
                          color: selectedPalette.fg,
                          bgcolor: selectedPalette.bg,
                          border: `1px solid ${selectedPalette.border}`,
                        }}
                      />
                      {selectedAttentionItem?.motivos?.some((m) => m === 'LESAO_REPORTADA' || m === 'LIBERACAO_SOLICITADA') ? (
                        <Chip
                          size="small"
                          variant="outlined"
                          label="Modo seguro"
                          sx={{ fontSize: '0.6875rem', fontWeight: 700, color: semantic.warning[500], borderColor: semantic.warning[500] }}
                        />
                      ) : null}
                    </Box>
                    {selected.nivelExperiencia ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', mt: 0.15 }}>
                        <Typography component="span" sx={{ fontSize: { xs: '0.6875rem', sm: '0.6875rem', lg: '0.76rem', xl: '0.8rem' }, color: surface[400] }}>
                          {selected.nivelExperiencia}
                        </Typography>
                        {selected.age > 0 ? (
                          <Chip
                            size="small"
                            label={`${selected.age} anos`}
                            sx={{ height: 18, fontSize: '0.6875rem', bgcolor: `${surface[500]}20`, color: surface[200] }}
                          />
                        ) : null}
                      </Box>
                    ) : null}
                    <Typography sx={{ fontSize: { xs: '0.6875rem', sm: '0.6875rem', lg: '0.6875rem', xl: '0.8rem' }, color: surface[400], mt: 0.2 }}>
                      {selected.discipline}
                    </Typography>
                  </Box>
                </Box>

                {/*
                  Ação primária no CABEÇALHO, não no rodapé. A auditoria mediu o antigo "Aprovar
                  plano" a y=863 — na borda da dobra, 28px de altura, e cinza no estado comum. Aqui
                  ele fica ao lado do nome do atleta, com altura e fonte legíveis, e **troca** de
                  ação conforme o estado em vez de aparecer morto.
                */}
                {/*
                  Só com prova e perfil carregado: "Sem prova cadastrada" ao lado do CTA gastava o
                  lugar de honra para dizer que não há dado, e durante o carregamento afirmava
                  uma ausência que ainda não se sabia.
                */}
                {nextRaceHeader ? <AthleteNextRace race={nextRaceHeader} /> : null}

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Button
                    data-testid="inbox-cta-primario"
                    variant={primaryAction.primary ? 'contained' : 'outlined'}
                    onClick={acionarCta}
                    disabled={actionAvailability === 'loading' || actionAvailability === 'forbidden'}
                    startIcon={actionAvailability === 'loading' ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={{
                      minHeight: 40,
                      fontSize: '0.875rem',
                      textTransform: 'none',
                      fontWeight: 700,
                      px: 2,
                      // Lime é ação primária; navegação ("Abrir plano") sai em neutro de propósito.
                      ...(primaryAction.primary ? PRIMARY_BTN_SX : {}),
                    }}
                  >
                    {actionAvailability === 'loading' ? 'Enviando…' : primaryAction.label}
                  </Button>

                  {/*
                    Rejeitar sai do menu "Mais ações" e fica ao lado de aprovar: são as duas faces
                    da mesma decisão, e esconder a que exige motivo escrito enviesa a escolha.
                  */}
                  {primaryAction.kind === 'aprovar-plano' ? (
                    <Button
                      variant="outlined"
                      onClick={openRejectDialog}
                      disabled={actionAvailability === 'loading' || actionAvailability === 'forbidden'}
                      sx={HEADER_SECONDARY_BTN_SX}
                    >
                      Rejeitar
                    </Button>
                  ) : null}

                  {/*
                    Editar a proposta da IA é uma das faces da decisão: fica visível ao lado de
                    aprovar, não num rodapé nem num menu (D4 de coach-inbox-notebook-height).
                  */}
                  <Button
                    variant="outlined"
                    startIcon={<TuneIcon />}
                    onClick={() => setActiveTab('plan')}
                    sx={HEADER_SECONDARY_BTN_SX}
                  >
                    Ajustar plano
                  </Button>

                  {actionAvailability === 'stale' ? (
                    <Typography sx={{ fontSize: '0.75rem', color: semantic.warning[500] }}>
                      O plano mudou em outra sessão. Recarregue para ver o estado atual.
                    </Typography>
                  ) : null}
                  {actionAvailability === 'forbidden' ? (
                    <Typography sx={{ fontSize: '0.75rem', color: semantic.warning[500] }}>
                      Você não tem permissão para esta ação.
                    </Typography>
                  ) : null}
                </Box>

              </Box>

              <AthleteKpiStrip kpis={athleteKpis} />
              {kpiAviso ? (
                <Typography
                  data-testid="inbox-kpi-aviso"
                  sx={{ px: { xs: 1.25, lg: 2, xl: 2.5 }, py: 0.5, fontSize: '0.6875rem', lineHeight: 1.4, color: surface[400], borderBottom: `1px solid ${content.divider}` }}
                >
                  {kpiAviso}{' '}
                  <Link component={RouterLink} to={ROUTES.COACH_ATHLETES} sx={{ color: surface[300], fontWeight: 600 }}>
                    Conferir integração
                  </Link>
                </Typography>
              ) : null}

              <Box sx={{ px: { xs: 1.1, sm: 1.2, lg: 1.3, xl: 2 }, pt: { xs: 0.35, sm: 0.45, lg: 0.5, xl: 0.8 }, borderBottom: `1px solid ${content.divider}` }}>
                <Tabs
                  value={currentTab}
                  onChange={(_, value) => setActiveTab(value as TabKey)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{
                    minHeight: { xs: 34, xl: 42 },
                    '& .MuiTab-root': {
                      minHeight: { xs: 34, xl: 42 },
                      px: { xs: 1, xl: 1.5 },
                      textTransform: 'none',
                      fontSize: { xs: '0.72rem', xl: '0.82rem' },
                      fontWeight: 600,
                      color: surface[400],
                      '& .MuiSvgIcon-root': { fontSize: { xs: 16, xl: 20 } },
                    },
                    // Tabs são navegação interna do painel, não ação primária — neutro alto contraste.
                    '& .Mui-selected': { color: surface[50] },
                    '& .MuiTabs-indicator': { backgroundColor: surface[50] },
                  }}
                >
                  {visibleTabs.map((tab) => (
                    <Tab key={tab.key} value={tab.key} icon={tab.icon} iconPosition="start" label={tab.label} />
                  ))}
                </Tabs>
              </Box>

              <Box ref={detalheRef} data-testid="inbox-detalhe-conteudo" sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: { xs: 0.9, sm: 1, lg: 1.15, xl: 2.25 } }}>
                {feedback ? (
                  <Alert
                    severity="success"
                    sx={{ mb: 1, bgcolor: `${semantic.success[500]}10`, border: `1px solid ${semantic.success[500]}33`, color: surface[50] }}
                    onClose={() => setFeedback(null)}
                  >
                    {feedback}
                  </Alert>
                ) : null}

                {/*
                  O painel monta a partir do resumo do roster e completa com o perfil. Enquanto
                  ele carrega — ou quando falha — a tela exibia os dados parciais sem dizer nada,
                  e o coach não tinha como saber se "—" era ausência de dado ou dado ainda a
                  caminho. A faixa avisa sem esconder o que já se sabe.
                */}
                {profileLoading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25 }}>
                    <CircularProgress size={14} />
                    <Typography sx={{ fontSize: '0.75rem', color: surface[400] }}>
                      Carregando o detalhe do atleta…
                    </Typography>
                  </Box>
                ) : profileError ? (
                  <Alert
                    severity="warning"
                    sx={{ mb: 1.25, py: 0.25 }}
                    action={
                      <Button size="small" onClick={() => void fetchSelectedProfile()} sx={{ textTransform: 'none' }}>
                        Tentar de novo
                      </Button>
                    }
                  >
                    Não foi possível carregar o detalhe deste atleta.
                  </Alert>
                ) : null}

                {currentTab === 'diagnosis' ? (
                  <DiagnosisTabPanel
                    selected={selected}
                    attentionItem={selectedAttentionItem}
                    attentionRecencyDays={selectedAttention?.recencyDays ?? null}
                    limiareisInferidos={selectedProfile?.limiareisInferidos ?? null}
                    pmc={selectedPmc}
                    onOpenPlan={() => setActiveTab('plan')}
                    nextAthlete={proximoEmAtencao}
                    onNext={irParaProximoEmAtencao}
                    onLesaoDecidida={handleCienteRegistrado}
                  />
                ) : null}

                {currentTab === 'season' ? (
                  <SeasonTabPanel
                    plan={season.plan}
                    loading={season.loading}
                    generating={season.generating}
                    loadError={season.loadError}
                    generateError={season.generateError}
                    approving={season.approving}
                    approveError={season.approveError}
                    hasTargetRace={hasTargetRace}
                    calibration={calibration}
                    adjusting={season.adjusting}
                    adjustError={season.adjustError}
                    recalculating={season.recalculating}
                    recalcError={season.recalcError}
                    onRecalculate={season.recalculate}
                    onClearRecalcError={season.clearRecalcError}
                    onGenerate={() => void season.generate()}
                    onApprove={() => void season.approve()}
                    onAdjust={() => void abrirAjusteDaTemporada()}
                    onRetry={() => void season.fetchPlan()}
                  />
                ) : null}

                {currentTab === 'plan' ? (
                  <PlanTabPanel
                    selectedProfile={selectedProfile}
                    reloadDashboard={reloadDashboard}
                    fetchSelectedProfile={fetchSelectedProfile}
                    onOpenRevisao={() => navigate('/coach/planos/revisao')}
                  />
                ) : null}

                {currentTab === 'races' ? (
                  <RacesSuggestionsTabPanel
                    selected={selected}
                    selectedProfile={selectedProfile}
                    onOpenCalendar={() => navigate('/coach/calendar')}
                    onOpenSuggestions={() => navigate('/coach/sugestoes')}
                    onDecisao={() => void fetchSelectedProfile()}
                    onCienteRegistrado={handleCienteRegistrado}
                  />
                ) : null}
              </Box>

              <CoachDialog
                open={rejectDialogOpen}
                onClose={closeRejectDialog}
                maxWidth="sm"
                title="Rejeitar plano"
                actions={
                  <>
                    <Button onClick={closeRejectDialog} sx={GHOST_BTN_SX}>
                      Cancelar
                    </Button>
                    <Button
                      variant="contained"
                      onClick={() => void handleRejectPlan(rejectReason)}
                      disabled={!rejectReason.trim()}
                      sx={DANGER_BTN_SX}
                    >
                      Confirmar rejeição
                    </Button>
                  </>
                }
              >
                <Typography sx={{ color: surface[400], fontSize: '0.9rem', mb: 2 }}>
                  Informe um motivo objetivo para a rejeição. Isso entra no histórico do plano.
                </Typography>
                <TextField
                  autoFocus
                  fullWidth
                  multiline
                  minRows={4}
                  label="Motivo"
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                />
              </CoachDialog>
            </>
          ) : (
            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography sx={{ fontSize: '1.2rem', fontWeight: 700, color: surface[50] }}>Selecione um atleta para ver os detalhes</Typography>
                <Typography sx={{ fontSize: '0.9rem', color: surface[400], mt: 0.8 }}>Os filtros ao lado mostram quem precisa de ação agora.</Typography>
              </Box>
            </Box>
          )}
        </Box>
      </Box>

      {/*
        Fallback do "Contato assistido": `navigator.clipboard` falha em contexto não-seguro e quando
        a permissão é negada. Sem este dialog, o botão trocaria o toast vazio antigo por um silêncio
        novo — o coach clicaria e nada aconteceria, de novo.
      */}
      <Dialog open={rascunhoContato != null} onClose={() => setRascunhoContato(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Rascunho da mensagem</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: '0.8rem', color: surface[400], mb: 1.5 }}>
            Não foi possível copiar automaticamente. Selecione o texto abaixo e copie.
          </Typography>
          <TextField
            multiline
            fullWidth
            minRows={6}
            value={rascunhoContato ?? ''}
            slotProps={{ input: { readOnly: true } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRascunhoContato(null)}>Fechar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default CoachInboxPage;
