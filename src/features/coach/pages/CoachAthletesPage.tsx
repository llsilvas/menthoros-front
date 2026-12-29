import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import { parseISO } from 'date-fns';
import { useDebounce } from '../../../shared/hooks/useDebounce';
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  Button,
  Chip,
  Stack,
  CircularProgress,
  Alert,
  Snackbar,
} from '@mui/material';
import {
  People as PeopleIcon,
  GroupsRounded as GroupsRoundedIcon,
  PersonalInjuryOutlined as PersonalInjuryOutlinedIcon,
  SportsScoreRounded as SportsScoreRoundedIcon,
  EventBusyOutlined as EventBusyOutlinedIcon,
  Search as SearchIcon,
  PersonAdd as PersonAddIcon,
  EventNote as EventNoteIcon,
  TrendingUp as TrendingUpIcon,
  Sync as SyncIcon,
  EditOutlined as EditIcon,
  DeleteOutline as DeleteIcon,
  MailOutline as MailOutlineIcon,
  Speed as SpeedIcon,
  EventBusy as EventBusyIcon,
  AutoAwesome as AutoAwesomeIcon,
  HowToReg as HowToRegIcon,
} from '@mui/icons-material';
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
  type GridColumnVisibilityModel,
  type GridRowSelectionModel,
  type GridCellParams,
  type GridRowParams,
} from '@mui/x-data-grid';
import PlanosDialog from '../../../components/features/planos/planosDialog';
import GerarProjecaoDialog from '../../../components/features/projecao/GerarProjecaoDialog';
import SyncStravaButton from '../../../components/features/strava/SyncStravaButton';
import AtletaDialog from '../../../components/features/atleta/AtletaDialog';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { CoachDialog } from '../../../shared/components/CoachDialog';
import { GHOST_BTN_SX } from '../../../shared/components/actionButtonSx';
import { AtletasService } from '../../../api/services/AtletasService';
import type { Atleta, CreateAtleta, UpdateAtleta } from '../../../types/Atleta';
import { content, primary, surface, semantic, glassSx } from '../../../theme/tokens';
import { elevation } from '../../../shared/design-tokens';
import { AthleteNameCell } from '../components/AthleteNameCell';
import { LiberarTreinoDialog } from '../components/LiberarTreinoDialog';
import { buildRegistrationNotice, podeLiberarParaTreino } from '../adapters/cadastroAdapters';
import { AthleteZonesDialogHost } from '../components/AthleteZonesDialogHost';
import { useRegisterPlanGenerationReload } from '../context/planGenerationContext';
import { PhaseIndicator } from '../../../shared/components/PhaseIndicator';
import type { TrainingPhase } from '../../../shared/components/PhaseIndicator';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { MetricCell } from '../../../shared/components/MetricCell';
import { useCoachRoster } from '../../../hooks/useCoachRoster';
import { EncerrarLoteDialog } from '../../../components/features/planos/EncerrarLoteDialog';
import { BatchPlanDialog } from '../../../components/features/planos/BatchPlanDialog';
import type { CoachLayoutOutletContext } from '../layout/CoachLayout';
import { buildRosterKpiViews, deriveRosterKpis, daysSinceLastActivity, INACTIVITY_THRESHOLD_DAYS } from '../adapters/rosterKpis';
import type { RosterKpiKey } from '../adapters/rosterKpis';
import { KpiStrip } from '../components/KpiStrip';
import { useCompactViewport } from '../hooks/useCompactViewport';
import { TELA_BAIXA } from '../theme/mediaQueries';
import { calcularAcwr, getAcwrZone } from '../adapters/coachInboxAdapters';
import { resolveStatusCobrancaBadge, formatProximoVencimento } from '../adapters/cobrancaAdapters';
import type { CoachAtletaStatus } from '../../../types/Coach';
import type { AthleteBillingStatus } from '../../../types/Atleta';
import { toneColor } from '../../../theme/toneColor';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Linha da grade de atletas (view-model do roster real). */
interface AthleteRow {
  id: string;
  name: string;
  phase?: string;
  status: CoachAtletaStatus;
  ctl?: number;
  atl?: number;
  tsb?: number;
  acwr?: number;
  weeklyVolume: number;
  lastActivity?: string;
  nextDueDate?: string;
  billingStatus?: AthleteBillingStatus;
  hasPendingSuggestion: boolean;
  registrationNotice?: string;
  canRelease: boolean;
}

type ViewKey = 'all' | 'at-risk' | 'taper';

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<CoachAtletaStatus, string> = {
  active:  'Ativo',
  warning: 'Atenção',
  danger:  'Alerta',
  paused:  'Pausado',
};

/** TSB a partir do qual a célula é marcada como perigo (sobrecarga). */
const TSB_DANGER_THRESHOLD = -30;

/** Colunas ocultas por padrão em viewport compacto (< lg). Ver comentário em `columnVisibility`. */
const COMPACT_HIDDEN_COLUMNS: GridColumnVisibilityModel = {
  phase: false,
  weeklyVolume: false,
  vencimentoPlano: false,
};

/** Mapeia o tom de uma métrica para a cor concreta do design system. */
const TRAINING_PHASES: readonly TrainingPhase[] = ['BASE', 'BUILD', 'ESPECIFICO', 'TAPER', 'RECOVERY'];

function asTrainingPhase(fase?: string): TrainingPhase | null {
  return fase && (TRAINING_PHASES as readonly string[]).includes(fase) ? (fase as TrainingPhase) : null;
}

function formatDate(iso: string): string {
  const d = parseISO(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

// ── View filter definitions ────────────────────────────────────────────────────

interface ViewDef {
  key: ViewKey;
  label: string;
  filter: (a: AthleteRow) => boolean;
}

const VIEWS: ViewDef[] = [
  { key: 'all',     label: 'Todos',    filter: () => true },
  { key: 'at-risk', label: 'Em risco', filter: (a) => a.status === 'danger' || a.status === 'warning' },
  { key: 'taper',   label: 'Em taper', filter: (a) => a.phase === 'TAPER' },
];

// ── KPI icons ─────────────────────────────────────────────────────────────────

const ROSTER_KPI_ICON: Record<RosterKpiKey, React.ReactNode> = {
  total: <GroupsRoundedIcon sx={{ color: surface[200] }} />,
  atRisk: <PersonalInjuryOutlinedIcon sx={{ color: semantic.danger[500] }} />,
  inTaper: <SportsScoreRoundedIcon sx={{ color: semantic.success[500] }} />,
  noActivity: <EventBusyOutlinedIcon sx={{ color: semantic.warning[500] }} />,
};

// ── Bulk action bar ────────────────────────────────────────────────────────────

function BulkBar({ count }: { count: number }) {
  return (
    <Box
      sx={{
        ...glassSx,
        borderRadius: 1.5,
        px: 2,
        py: 1,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        backgroundColor: `${primary[500]}15`,
        borderColor: `${primary[500]}33`,
      }}
    >
      <Typography sx={{ fontSize: '0.8rem', color: primary[500], fontWeight: 600 }}>
        {count} selecionado{count !== 1 ? 's' : ''}
      </Typography>
      <Button size="small" variant="outlined" color="primary" sx={{ fontSize: '0.75rem', py: 0.25, px: 1 }}>
        Mensagem
      </Button>
      <Button size="small" variant="outlined" color="primary" sx={{ fontSize: '0.75rem', py: 0.25, px: 1 }}>
        Exportar
      </Button>
    </Box>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

/** Ação por-atleta acionada pelo menu da grade. */
type RosterActionType = 'plano' | 'projecao' | 'strava' | 'zonas' | 'atleta-new' | 'atleta-edit' | 'atleta-delete' | 'atleta-convite' | 'atleta-liberar';

export default function CoachAthletesPage() {
  const navigate = useNavigate();
  // O badge "Revisão de planos" da sidebar deriva das revisões carregadas no CoachLayout, que só
  // as recarrega ao aprovar/rejeitar. Gerar plano aqui cria um AGUARDANDO_REVISAO que o shell não
  // enxergaria sem reload manual — por isso a página avisa o layout depois de cada geração.
  const { reviewFetchPendentes } = useOutletContext<CoachLayoutOutletContext>();
  const [searchRaw, setSearchRaw] = useState('');
  const [activeView, setActiveView] = useState<ViewKey>('all');
  const [statusFilter, setStatusFilter] = useState<CoachAtletaStatus | 'all'>('all');
  const [selection, setSelection]   = useState<GridRowSelectionModel>({ type: 'include', ids: new Set() });

  // Ação por-atleta acionada pelo menu da grade (plano / projeção / strava / CRUD)
  const [action, setAction] = useState<RosterActionType | null>(null);
  const [actionTarget, setActionTarget] = useState<{ atletaId: string; nome: string } | null>(null);
  const [atletaParaEditar, setAtletaParaEditar] = useState<Atleta | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [avisoAcao, setAvisoAcao] = useState<string | null>(null);
  const closeAction = useCallback(() => { setAction(null); setActionTarget(null); setAtletaParaEditar(null); }, []);

  const search = useDebounce(searchRaw, 300);

  const { roster, loading, error, fetchRoster } = useCoachRoster();
  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  // No terminal de sucesso da geração, o provider recarrega o roster (vencimento novo na linha) e as
  // revisões pendentes — independente de o PlanosDialog estar aberto ou não.
  const recarregarAposGeracao = useCallback(() => {
    void fetchRoster();
    void reviewFetchPendentes();
  }, [fetchRoster, reviewFetchPendentes]);
  useRegisterPlanGenerationReload(recarregarAposGeracao);

  const [loteDialogOpen, setLoteDialogOpen] = useState(false);
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);

  // CRUD de atleta (reusa AtletaDialog/AtletasService legados; recarrega o roster ao salvar/excluir)
  const abrirNovoAtleta = () => { setAtletaParaEditar(null); setActionTarget(null); setAction('atleta-new'); };

  const abrirEdicaoAtleta = useCallback(async (atletaId: string, nome: string) => {
    setActionTarget({ atletaId, nome });
    try {
      const atleta = await AtletasService.buscarAtletaPorId(atletaId);
      setAtletaParaEditar(atleta);
      setAction('atleta-edit');
    } catch {
      closeAction();
      setErroAcao('Não foi possível carregar os dados do atleta para edição.');
    }
  }, [closeAction]);

  const [convidando, setConvidando] = useState(false);

  /**
   * Envia o convite de acesso.
   *
   * O endpoint recusa atleta sem e-mail (422). Traduzir esse caso é o que evita a mensagem
   * genérica "não foi possível": o coach precisa saber que a saída é editar o atleta e preencher
   * o e-mail, não tentar de novo.
   */
  const confirmarConvite = async () => {
    if (!actionTarget) return;
    setConvidando(true);
    setErroAcao(null);
    try {
      await AtletasService.convidarAtleta(actionTarget.atletaId);
      setAvisoAcao(`Convite enviado para ${actionTarget.nome}.`);
      closeAction();
    } catch (err) {
      const falha = err as { status?: number; body?: { code?: unknown } } | null;
      // Decide pelo `code`, nunca só pelo status: o 409 também sai da corrida de duas emissões, que não
      // tem `code`, e nesse caso "já tem conta" seria falso. Não reusa `describeAthleteSaveError`, que
      // devolve o `message` do servidor quando falta `code`.
      if (falha?.status === 409 && falha.body?.code === 'ATLETA_JA_VINCULADO') {
        setErroAcao(`${actionTarget.nome} já tem conta de acesso. Peça para entrar pelo login; um novo convite não é necessário.`);
      } else if (falha?.status === 422) {
        setErroAcao(`${actionTarget.nome} não tem e-mail cadastrado. Edite o atleta, informe o e-mail e envie o convite de novo.`);
      } else {
        setErroAcao('Não foi possível enviar o convite.');
      }
      closeAction();
    } finally {
      setConvidando(false);
    }
  };

  const salvarAtleta = async (dados: CreateAtleta | UpdateAtleta) => {
    if (action === 'atleta-edit' && atletaParaEditar) {
      // Vai só o que o diálogo alterou: o PUT preserva o que não for enviado.
      await AtletasService.atualizarAtleta(atletaParaEditar.id, dados as UpdateAtleta);
    } else {
      await AtletasService.cadastraAtleta(dados as CreateAtleta);
    }
    await fetchRoster();
  };

  const confirmarExclusao = async () => {
    if (!actionTarget) return;
    setDeleting(true);
    try {
      await AtletasService.deletarAtleta(actionTarget.atletaId);
      closeAction();
      await fetchRoster();
    } catch {
      setErroAcao('Não foi possível excluir o atleta.');
    } finally {
      setDeleting(false);
    }
  };

  const hoje = useMemo(() => new Date(), []);

  // Roster real → view-model da grade
  const athletes = useMemo<AthleteRow[]>(
    () =>
      roster.map((a) => ({
        id: a.atletaId,
        name: a.nome,
        phase: a.fase,
        status: a.status,
        ctl: a.ctl,
        atl: a.atl,
        tsb: a.tsb,
        acwr: calcularAcwr(a.atl ?? null, a.ctl ?? null) ?? undefined,
        weeklyVolume: a.weeklyVolume,
        lastActivity: a.lastActivity,
        nextDueDate: a.nextDueDate,
        billingStatus: a.billingStatus,
        hasPendingSuggestion: a.hasPendingSuggestion,
        registrationNotice: buildRegistrationNotice(a),
        canRelease: podeLiberarParaTreino(a),
      })),
    [roster],
  );

  // Computed rows
  const rows = useMemo(() => {
    const viewFilter = VIEWS.find((v) => v.key === activeView)?.filter ?? (() => true);
    return athletes.filter((a) => {
      if (!viewFilter(a)) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (search && !a.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [athletes, activeView, statusFilter, search]);

  // KPIs (sempre sobre o roster completo)
  const kpis = useMemo(() => deriveRosterKpis(roster, hoje), [roster, hoje]);
  const rosterKpiViews = useMemo(() => buildRosterKpiViews(kpis), [kpis]);

  const selectedCount = selection.type === 'include' ? selection.ids.size : 0;
  const selectedAtletaIds = useMemo(
    () => (selection.type === 'include' ? Array.from(selection.ids).map(String) : []),
    [selection],
  );

  /*
    Em viewport compacto (< lg) as colunas somavam ~1.050px fixos e a grade rolava na horizontal,
    escondendo justamente "Última atividade" e as ações. Saem por padrão as colunas que não
    sustentam uma decisão de triagem (fase, volume semanal, vencimento) — o coach reativa qualquer
    uma pelo menu de colunas da grade, e a escolha dele vale enquanto a página estiver montada.
  */
  const compact = useCompactViewport();
  const [columnVisibility, setColumnVisibility] = useState<GridColumnVisibilityModel>(
    () => (compact ? COMPACT_HIDDEN_COLUMNS : {}),
  );
  useEffect(() => {
    setColumnVisibility(compact ? COMPACT_HIDDEN_COLUMNS : {});
  }, [compact]);

  // Column definitions
  const columns: GridColDef<AthleteRow>[] = useMemo(() => [
    {
      field: 'name',
      headerName: 'Atleta',
      flex: 1.8,
      minWidth: 160,
      renderCell: ({ row }) => (
        <AthleteNameCell id={row.id} name={row.name} hasPendingSuggestion={row.hasPendingSuggestion} registrationNotice={row.registrationNotice} />
      ),
    },
    {
      field: 'phase',
      headerName: 'Fase',
      width: 130,
      renderCell: ({ row }) => {
        const phase = asTrainingPhase(row.phase);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
            {phase ? (
              <PhaseIndicator phase={phase} variant="pill" />
            ) : (
              <Typography sx={{ fontSize: '0.8rem', color: surface[500] }}>—</Typography>
            )}
          </Box>
        );
      },
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 110,
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <StatusBadge variant={row.status} label={STATUS_LABEL[row.status]} size="sm" />
        </Box>
      ),
    },
    {
      field: 'ctl',
      headerName: 'CTL',
      width: 80,
      type: 'number',
      headerAlign: 'left',
      align: 'left',
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <MetricCell value={row.ctl ?? '—'} size="sm" tooltip="Carga de Treino Crônica" />
        </Box>
      ),
    },
    {
      field: 'atl',
      headerName: 'ATL',
      width: 80,
      type: 'number',
      headerAlign: 'left',
      align: 'left',
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <MetricCell value={row.atl ?? '—'} size="sm" tooltip="Carga de Treino Aguda" />
        </Box>
      ),
    },
    {
      field: 'tsb',
      headerName: 'TSB',
      width: 80,
      type: 'number',
      headerAlign: 'left',
      align: 'left',
      cellClassName: (params: GridCellParams<AthleteRow>) =>
        params.row.tsb != null && params.row.tsb < TSB_DANGER_THRESHOLD ? 'tsb-danger' : '',
      renderCell: ({ row }) => (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            height: '100%',
            color: row.tsb != null && row.tsb < TSB_DANGER_THRESHOLD ? semantic.danger[500] : 'inherit',
          }}
        >
          <MetricCell value={row.tsb ?? '—'} size="sm" tooltip="Balanço de Estresse de Treino" />
        </Box>
      ),
    },
    {
      field: 'acwr',
      headerName: 'ACWR',
      width: 80,
      type: 'number',
      headerAlign: 'left',
      align: 'left',
      renderCell: ({ row }) => {
        const acwr = row.acwr;
        const color = acwr == null ? 'inherit' : toneColor(getAcwrZone(acwr).tone, surface[400]);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', color }}>
            <MetricCell value={acwr != null ? acwr.toFixed(2) : '—'} size="sm" tooltip="Razão Carga Aguda:Crônica (ATL/CTL) — risco de lesão" />
          </Box>
        );
      },
    },
    {
      field: 'weeklyVolume',
      headerName: 'Vol. sem. (km)',
      width: 120,
      type: 'number',
      headerAlign: 'left',
      align: 'left',
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <Typography sx={{ fontSize: '0.8rem', color: surface[50], fontVariantNumeric: 'tabular-nums' }}>
            {row.weeklyVolume} km
          </Typography>
        </Box>
      ),
    },
    {
      field: 'lastActivity',
      headerName: 'Última atividade',
      width: 140,
      renderCell: ({ row }) => {
        if (!row.lastActivity) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
              <Typography sx={{ fontSize: '0.78rem', color: surface[500] }}>Sem atividade</Typography>
            </Box>
          );
        }
        const days = daysSinceLastActivity(row.lastActivity, hoje) ?? 0;
        const color = days >= INACTIVITY_THRESHOLD_DAYS ? semantic.warning[500] : surface[400];
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%' }}>
            <Typography sx={{ fontSize: '0.8rem', color: surface[50] }}>
              {formatDate(row.lastActivity)}
            </Typography>
            <Typography sx={{ fontSize: '0.68rem', color }}>
              {days === 0 ? 'hoje' : `há ${days}d`}
            </Typography>
          </Box>
        );
      },
    },
    {
      field: 'vencimentoPlano',
      headerName: 'Vencimento',
      width: 140,
      renderCell: ({ row }) => {
        if (!row.nextDueDate) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
              <Typography sx={{ fontSize: '0.78rem', color: surface[500] }}>—</Typography>
            </Box>
          );
        }
        const badge = resolveStatusCobrancaBadge(row.billingStatus);
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: '100%' }}>
            <Typography sx={{ fontSize: '0.8rem', color: surface[50] }}>
              {formatProximoVencimento(row.nextDueDate)}
            </Typography>
            {badge && <StatusBadge variant={badge.variant} label={badge.label} size="sm" />}
          </Box>
        );
      },
    },
    {
      field: 'actions',
      type: 'actions',
      headerName: 'Ações',
      width: 70,
      getActions: (params: GridRowParams<AthleteRow>) => {
        const target = { atletaId: params.row.id, nome: params.row.name };
        const open = (type: RosterActionType) => () => { setActionTarget(target); setAction(type); };
        return [
          <GridActionsCellItem key="plano" icon={<EventNoteIcon />} label="Plano" showInMenu onClick={open('plano')} />,
          <GridActionsCellItem key="strava" icon={<SyncIcon />} label="Sincronizar Strava" showInMenu onClick={open('strava')} />,
          <GridActionsCellItem key="projecao" icon={<TrendingUpIcon />} label="Projeção de prova" showInMenu onClick={open('projecao')} />,
          <GridActionsCellItem key="zonas" icon={<SpeedIcon />} label="Zonas" showInMenu onClick={open('zonas')} />,
          <GridActionsCellItem key="editar" icon={<EditIcon />} label="Editar" showInMenu onClick={() => { void abrirEdicaoAtleta(target.atletaId, target.nome); }} />,
          <GridActionsCellItem key="convite" icon={<MailOutlineIcon />} label="Enviar convite" showInMenu onClick={open('atleta-convite')} />,
          ...(params.row.canRelease
            ? [<GridActionsCellItem key="liberar" icon={<HowToRegIcon />} label="Liberar para treino" showInMenu onClick={open('atleta-liberar')} />]
            : []),
          <GridActionsCellItem key="excluir" icon={<DeleteIcon />} label="Excluir" showInMenu onClick={open('atleta-delete')} />,
        ];
      },
    },
  ], [hoje, abrirEdicaoAtleta]);

  const statusOptions: Array<{ value: CoachAtletaStatus | 'all'; label: string }> = [
    { value: 'all',     label: 'Todos os status' },
    { value: 'active',  label: 'Ativo'   },
    { value: 'warning', label: 'Atenção' },
    { value: 'danger',  label: 'Alerta'  },
    { value: 'paused',  label: 'Pausado' },
  ];

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        p: { xs: 2, lg: 3 },
        gap: 2,
        bgcolor: elevation.base,
        overflow: 'hidden',
        [TELA_BAIXA]: { gap: 1.25 },
      }}
    >
      {/* ── Page header ── */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        {/* Title */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <PeopleIcon sx={{ color: primary[500], fontSize: 28 }} />
          <Box>
            <Typography
              variant="h5"
              sx={{ fontWeight: 800, color: surface[50], lineHeight: 1.1 }}
            >
              Atletas{' '}
              <Typography component="span" sx={{ fontWeight: 400, color: surface[500], fontSize: '1rem' }}>
                ({roster.length})
              </Typography>
            </Typography>
            <Typography variant="body2" sx={{ color: surface[400], [TELA_BAIXA]: { display: 'none' } }}>
              Visão geral do time com métricas de carga
            </Typography>
          </Box>
        </Box>

        {/* Controls */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          {/* Search */}
          <TextField
            size="small"
            placeholder="Buscar atleta..."
            value={searchRaw}
            onChange={(e) => setSearchRaw(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: surface[500] }} />
                </InputAdornment>
              ),
            }}
            sx={{
              width: { xs: 170, lg: 200 },
              '& .MuiInputBase-input': { fontSize: '0.85rem' },
            }}
          />

          {/* Status filter */}
          <TextField
            select
            size="small"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CoachAtletaStatus | 'all')}
            SelectProps={{ native: true }}
            sx={{ width: { xs: 140, lg: 150 }, '& .MuiInputBase-input': { fontSize: '0.85rem' } }}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </TextField>

          {/* Add athlete */}
          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<PersonAddIcon />}
            sx={{ fontWeight: 600, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
            onClick={abrirNovoAtleta}
          >
            Adicionar
          </Button>

          {/* Encerrar semana de todos (lote da assessoria) */}
          <Button
            variant="outlined"
            color="warning"
            size="small"
            startIcon={<EventBusyIcon />}
            sx={{ fontWeight: 600, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
            onClick={() => setLoteDialogOpen(true)}
          >
            {selectedCount > 0 ? `Encerrar semana (${selectedCount})` : 'Encerrar semana de todos'}
          </Button>

          {/* Gerar planos em lote (atletas selecionados) */}
          <Button
            variant="outlined"
            color="primary"
            size="small"
            startIcon={<AutoAwesomeIcon />}
            disabled={selectedCount === 0}
            sx={{ fontWeight: 600, fontSize: '0.8rem', whiteSpace: 'nowrap' }}
            onClick={() => setBatchDialogOpen(true)}
          >
            Gerar planos{selectedCount > 0 ? ` (${selectedCount})` : ''}
          </Button>
        </Box>
      </Box>

      {/* ── View chips ── */}
      <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
        {VIEWS.map((view) => (
          <Chip
            key={view.key}
            label={view.label}
            size="small"
            onClick={() => setActiveView(view.key)}
            variant={activeView === view.key ? 'filled' : 'outlined'}
            sx={{
              fontSize: '0.75rem',
              fontWeight: activeView === view.key ? 600 : 400,
              borderColor: activeView === view.key ? primary[500] : `${surface[0]}33`,
              backgroundColor: activeView === view.key ? `${primary[500]}26` : 'transparent',
              color: activeView === view.key ? primary[500] : surface[400],
              '&:hover': {
                backgroundColor: activeView === view.key ? `${primary[500]}33` : `${surface[0]}0F`,
                borderColor: activeView === view.key ? primary[500] : `${surface[0]}4D`,
              },
            }}
          />
        ))}
        {/*
          Legenda do ponto laranja, só quando ele está na tela: sem ela, o treinador via um pontinho
          ao lado do avatar e não sabia se era erro. O `aria-label` do ponto já cobria o leitor de
          tela; isto cobre quem enxerga.
        */}
        {athletes.some((a) => a.hasPendingSuggestion) && (
          <Typography
            component="span"
            sx={{ ml: 'auto !important', display: 'inline-flex', alignItems: 'center', gap: 0.75, fontSize: '0.6875rem', color: surface[400], whiteSpace: 'nowrap' }}
          >
            <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: semantic.warning[500] }} />
            sugestão pendente para revisar
          </Typography>
        )}
      </Stack>

      {/* ── KPI row: mesma faixa do Inbox; o ícone identifica a métrica pela cor ── */}
      <KpiStrip
        items={rosterKpiViews.map((v) => ({ ...v, icon: ROSTER_KPI_ICON[v.key] }))}
        testIdPrefix="roster-kpi"
        sx={{ border: `1px solid ${content.divider}`, borderRadius: 2, overflow: 'hidden' }}
      />

      {/* ── Bulk action bar (visible when selection > 0) ── */}
      {selectedCount > 0 && <BulkBar count={selectedCount} />}

      {/* ── Conteúdo: erro / carregando / grade ── */}
      {error ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => fetchRoster()}>
              Tentar novamente
            </Button>
          }
        >
          Não foi possível carregar o roster da assessoria.
        </Alert>
      ) : loading && roster.length === 0 ? (
        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            borderRadius: 2,
            overflow: 'hidden',
            border: `1px solid ${surface[0]}1A`,
            // TSB danger cell class
            '& .tsb-danger': {
              backgroundColor: `${semantic.danger[500]}1A`,
            },
          }}
        >
          <DataGrid<AthleteRow>
            rows={rows}
            columns={columns}
            checkboxSelection
            disableRowSelectionOnClick
            rowSelectionModel={selection}
            onRowSelectionModelChange={setSelection}
            columnVisibilityModel={columnVisibility}
            onColumnVisibilityModelChange={setColumnVisibility}
            onRowClick={(params, event) => {
                const target = event.target as HTMLElement;
                if (target.closest('[data-field="__check__"]') || target.closest('[data-field="actions"]')) return;
                navigate(`/coach/athletes/${params.id}`);
            }}
            rowHeight={52}
            columnHeaderHeight={44}
            pageSizeOptions={[10, 25, 50]}
            initialState={{
              pagination: { paginationModel: { pageSize: 10 } },
            }}
            localeText={{
              noRowsLabel: 'Nenhum atleta na sua assessoria ainda',
              footerRowSelected: (count) =>
                count === 1 ? `${count} atleta selecionado` : `${count} atletas selecionados`,
            }}
            sx={{
              border: 'none',
              height: '100%',
              fontFamily: 'inherit',
              '& .MuiDataGrid-row': {
                cursor: 'pointer',
              },
              '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': {
                outline: 'none',
              },
              '& .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-columnHeader:focus-within': {
                outline: 'none',
              },
            }}
          />
        </Box>
      )}

      {actionTarget && (
        <>
          <PlanosDialog
            open={action === 'plano'}
            onClose={() => { closeAction(); void fetchRoster(); }}
            atletaId={actionTarget.atletaId}
            atletaNome={actionTarget.nome}
            onPlanoGerado={() => { void reviewFetchPendentes(); }}
          />
          {/* Projeção é read-only (gera snapshot de previsão) — não altera o roster, logo não recarrega. */}
          <GerarProjecaoDialog
            open={action === 'projecao'}
            onClose={closeAction}
            atletaId={actionTarget.atletaId}
            atletaNome={actionTarget.nome}
          />
          <CoachDialog
            open={action === 'strava'}
            onClose={closeAction}
            maxWidth="xs"
            title={`Sincronizar Strava — ${actionTarget.nome}`}
            actions={
              <Button onClick={closeAction} sx={GHOST_BTN_SX}>Fechar</Button>
            }
          >
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <SyncStravaButton
                atletaId={actionTarget.atletaId}
                connected
                onSyncComplete={() => { void fetchRoster(); }}
              />
            </Box>
          </CoachDialog>
          <AthleteZonesDialogHost
            open={action === 'zonas'}
            atletaId={actionTarget.atletaId}
            nomeAtleta={actionTarget.nome}
            onClose={closeAction}
            onSalvo={() => setAvisoAcao(`Zonas de ${actionTarget.nome} atualizadas.`)}
          />
          {action === 'atleta-liberar' && (
            <LiberarTreinoDialog
              atletaId={actionTarget.atletaId}
              nome={actionTarget.nome}
              onClose={closeAction}
              onLiberado={() => {
                setAvisoAcao(`${actionTarget.nome} liberado para treino.`);
                closeAction();
                void fetchRoster();
              }}
            />
          )}
          <ConfirmDialog
            open={action === 'atleta-convite'}
            title="Enviar convite"
            message={`Enviar o convite de acesso para ${actionTarget.nome}? Ele receberá um e-mail para criar a conta. Reenviar dispara outro e-mail.`}
            confirmLabel="Enviar"
            loading={convidando}
            onClose={closeAction}
            onConfirm={confirmarConvite}
          />
          <ConfirmDialog
            open={action === 'atleta-delete'}
            title="Excluir atleta"
            message={`Excluir ${actionTarget.nome}? Esta ação não pode ser desfeita.`}
            confirmLabel="Excluir"
            severity="danger"
            loading={deleting}
            onClose={closeAction}
            onConfirm={confirmarExclusao}
          />
        </>
      )}

      {/* Criar/editar atleta — fora do guard de actionTarget pois "Novo atleta" não tem alvo. */}
      <AtletaDialog
        open={action === 'atleta-new' || action === 'atleta-edit'}
        onClose={closeAction}
        onSave={salvarAtleta}
        atleta={atletaParaEditar ?? undefined}
      />

      <EncerrarLoteDialog
        open={loteDialogOpen}
        onClose={() => setLoteDialogOpen(false)}
        atletaIds={selectedAtletaIds}
        onEncerrado={() => { void fetchRoster(); }}
        resolveNomeAtleta={(id) => roster.find((a) => a.atletaId === id)?.nome ?? id}
      />

      <BatchPlanDialog
        open={batchDialogOpen}
        onClose={() => setBatchDialogOpen(false)}
        atletaIds={selectedAtletaIds}
        onConcluido={() => {
          setSelection({ type: 'include', ids: new Set() });
          void fetchRoster();
          void reviewFetchPendentes();
        }}
        resolveNomeAtleta={(id) => roster.find((a) => a.atletaId === id)?.nome ?? id}
      />

      <Snackbar
        open={avisoAcao !== null}
        autoHideDuration={6000}
        onClose={() => setAvisoAcao(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" variant="filled" onClose={() => setAvisoAcao(null)}>
          {avisoAcao}
        </Alert>
      </Snackbar>

      <Snackbar
        open={erroAcao !== null}
        autoHideDuration={6000}
        onClose={() => setErroAcao(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" onClose={() => setErroAcao(null)}>
          {erroAcao}
        </Alert>
      </Snackbar>
    </Box>
  );
}
