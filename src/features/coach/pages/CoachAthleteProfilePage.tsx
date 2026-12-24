import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Divider,
    Grid,
    Paper,
    Skeleton,
    Typography,
} from '@mui/material';
import {
    ArrowBack as ArrowBackIcon,
    Refresh as RefreshIcon,
    EmojiEvents as EmojiEventsIcon,
    AssignmentInd as AssignmentIndIcon,
} from '@mui/icons-material';
import type { PMCRange } from '../../athlete/components/PMCChart';
import { buildPmcDataPoints } from '../../athlete/adapters/pmcAdapter';

const PMCChart = lazy(() => import('../../athlete/components/PMCChart'));
import { CoachAthleteAvatar } from '../components/CoachAthleteAvatar';
import { AdherenceChart } from '../components/AdherenceChart';
import { CurrentWeekPlan } from '../components/CurrentWeekPlan';
import { RecentSignalsPanel } from '../components/RecentSignalsPanel';
import { RecentSuggestionsPanel } from '../components/RecentSuggestionsPanel';
import { RecentTrainingsPanel } from '../components/RecentTrainingsPanel';
import { MelhoresEsforcosPanel } from '../components/MelhoresEsforcosPanel';
import { KudosDialog } from '../components/KudosDialog';
import ProvasDialog from '../../../components/features/provas/ProvasDialog';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { resolveStatusCobrancaBadge, formatProximoVencimento } from '../adapters/cobrancaAdapters';
import { useAthleteProfile } from '../../../hooks/useAthleteProfile';
import { useWeeklyAthleteReview } from '../hooks/useWeeklyAthleteReview';
import { buildWeeklyReviewFromDto } from '../adapters/weeklyReviewAdapters';
import { WeeklyReviewCard } from '../components/WeeklyReviewCard';
import { useEnviarKudos } from '../../../hooks/useEnviarKudos';
import { useCoachAthleteRaces } from '../hooks/useCoachAthleteRaces';
import { AthleteRacesPanel } from '../components/AthleteRacesPanel';
import { CobrancaAtletaSection } from '../components/CobrancaAtletaSection';
import { CoachWatchLine } from '../components/CoachWatchLine';
import { buildWatchChannelFromConexao } from '../adapters/watchChannel';
import { useUserInfo } from '../../../hooks/useUserInfo';
import { buildCoachRaceList } from '../adapters/coachRaceAdapters';
import type { CoachLayoutOutletContext } from '../layout/CoachLayout';
import { surface } from '../../../theme/tokens';
import { elevation } from '../../../shared/design-tokens';
import type { MotivoKudos } from '../../../types/Kudos';
import { ApiError } from '../../../api';

// Curados em KudosService.ts (mensagens PT-BR estáticas, seguras para exibir). Qualquer outro
// status (500, rede, etc.) cai no fallback genérico — request.ts pode incluir o corpo bruto da
// resposta na mensagem desses casos, que não deve ser exibido diretamente ao coach.
const KUDO_STATUS_CURADOS = new Set([400, 403, 404, 409]);

function mensagemErroKudo(error: Error | null): string | undefined {
    if (!error) return undefined;
    if (error instanceof ApiError && KUDO_STATUS_CURADOS.has(error.status)) return error.message;
    return 'Não foi possível registrar o reconhecimento. Tente novamente.';
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Paper
            elevation={0}
            sx={{
                p: 2.5,
                height: '100%',
                borderRadius: 2,
                border: `1px solid ${surface[0]}1A`,
            }}
        >
            <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: surface[400], textTransform: 'uppercase', letterSpacing: 1 }}
            >
                {title}
            </Typography>
            <Divider sx={{ my: 1.5, borderColor: `${surface[0]}12` }} />
            {children}
        </Paper>
    );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function CoachAthleteProfilePage() {
    const { atletaId } = useParams<{ atletaId: string }>();
    const navigate = useNavigate();
    const [pmcRange, setPmcRange] = useState<PMCRange>('12w');
    const [kudosOpen, setKudosOpen] = useState(false);
    const [provasOpen, setProvasOpen] = useState(false);
    const { roles } = useUserInfo();
    const isProprietario = Boolean(roles?.includes('PROPRIETARIO'));

    const { profile, isLoading, error, errorKind, fetchProfile } = useAthleteProfile(atletaId);
    const {
        revisao,
        isLoading: revisaoLoading,
        error: revisaoError,
        naoDisponivel: revisaoNaoDisponivel,
        fetchRevisao,
    } = useWeeklyAthleteReview(atletaId);
    const revisaoVm = useMemo(() => (revisao ? buildWeeklyReviewFromDto(revisao) : null), [revisao]);
    const { enviar: enviarKudo, loading: enviandoKudo, error: kudoError } = useEnviarKudos();
    // Fora do CoachLayout (testes, rotas isoladas) não há contexto — a fila só é recarregada quando existe.
    const layoutContext = useOutletContext<CoachLayoutOutletContext | undefined>();
    const {
        provas, pendentes, loading: provasLoading, acting: cienteActing, error: provasError,
        fetchRaces, marcarCiente,
    } = useCoachAthleteRaces(atletaId);
    const provasVm = useMemo(() => buildCoachRaceList(provas, pendentes), [provas, pendentes]);

    async function handleCiente(provaId: string) {
        try {
            await marcarCiente(provaId);
            await layoutContext?.refetchQueue?.();
        } catch {
            // o erro já fica exposto pelo hook e renderizado no card
        }
    }

    async function handleEnviarKudo(motivo: MotivoKudos) {
        await enviarKudo(atletaId!, { motivo });
        setKudosOpen(false);
    }

    const pmcData = useMemo(() => buildPmcDataPoints(profile?.pmc ?? []), [profile?.pmc]);

    if (!atletaId) {
        return (
            <Box sx={{ p: 4, textAlign: 'center' }}>
                <Typography color="text.secondary">ID do atleta ausente na URL</Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                minHeight: '100%',
                bgcolor: elevation.base,
                p: { xs: 2, md: 3 },
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
            }}
        >
            {/* ── Navegação ── */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Button
                    size="small"
                    startIcon={<ArrowBackIcon />}
                    onClick={() => navigate('/coach/athletes')}
                    sx={{ color: surface[400], fontSize: '0.8rem' }}
                >
                    Atletas
                </Button>
            </Box>

            {/* ── Header do atleta ── */}
            {isLoading && !profile ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Skeleton variant="circular" width={56} height={56} />
                    <Box>
                        <Skeleton variant="text" width={200} height={28} />
                        <Skeleton variant="text" width={120} height={20} />
                    </Box>
                </Box>
            ) : profile ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <CoachAthleteAvatar
                        athlete={{ id: atletaId, name: profile.nomeAtleta }}
                        size="md"
                        status="none"
                    />
                    <Box>
                        <Typography variant="h5" sx={{ fontWeight: 800, color: surface[50] }}>
                            {profile.nomeAtleta}
                        </Typography>
                        <Typography variant="body2" sx={{ color: surface[400] }}>
                            {profile.nivelExperiencia
                                ? profile.nivelExperiencia.replace(/_/g, ' ')
                                : 'Nível não informado'}
                            {profile.objetivo ? ` · ${profile.objetivo}` : ''}
                        </Typography>
                        {profile.nextDueDate && (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                                <Typography variant="caption" sx={{ color: surface[400] }}>
                                    Vencimento: {formatProximoVencimento(profile.nextDueDate)}
                                </Typography>
                                {(() => {
                                    const badge = resolveStatusCobrancaBadge(profile.billingStatus);
                                    return badge ? <StatusBadge variant={badge.variant} label={badge.label} size="sm" /> : null;
                                })()}
                            </Box>
                        )}
                        <CoachWatchLine relogio={profile.relogio} avisos={profile.avisos} conexaoCanal={profile.conexaoCanal} />
                    </Box>
                    <Box sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
                        <Button
                            size="small"
                            startIcon={<AssignmentIndIcon />}
                            onClick={() => navigate(`/coach/athletes/${atletaId}/onboarding`)}
                            sx={{ color: surface[400] }}
                        >
                            Preencher onboarding
                        </Button>
                        <Button
                            size="small"
                            startIcon={<EmojiEventsIcon />}
                            onClick={() => setKudosOpen(true)}
                            sx={{ color: surface[400] }}
                        >
                            Reconhecer progresso
                        </Button>
                        <Button
                            size="small"
                            startIcon={<RefreshIcon />}
                            onClick={() => fetchProfile()}
                            sx={{ color: surface[400] }}
                        >
                            Atualizar
                        </Button>
                    </Box>
                </Box>
            ) : null}

            {/* ── Erro ── */}
            {error && (
                <Alert
                    severity={errorKind === 'timeout' ? 'warning' : 'error'}
                    action={
                        <Button color="inherit" size="small" onClick={() => fetchProfile()}>
                            Tentar novamente
                        </Button>
                    }
                >
                    {errorKind === 'timeout'
                        ? 'O servidor demorou para responder. Tente novamente.'
                        : 'Não foi possível carregar o perfil do atleta.'}
                </Alert>
            )}

            {/* ── Avisos de falha parcial ── */}
            {profile?.avisos && profile.avisos.length > 0 && (
                <Alert severity="warning" sx={{ fontSize: '0.8rem' }}>
                    Alguns blocos não carregaram: {profile.avisos.join(', ')}.
                </Alert>
            )}

            {/* ── Conteúdo ── */}
            {isLoading && !profile ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                    <CircularProgress />
                </Box>
            ) : profile ? (
                <Grid container spacing={3}>
                    {/* PMC — largura total */}
                    <Grid size={12}>
                        <SectionCard title="Performance Management Chart">
                            <Suspense fallback={<Box sx={{ py: 4, textAlign: 'center' }}><CircularProgress size={24} /></Box>}>
                                <PMCChart
                                    data={pmcData}
                                    range={pmcRange}
                                    onRangeChange={setPmcRange}
                                />
                            </Suspense>
                        </SectionCard>
                    </Grid>

                    {/* Plano vigente — 8 colunas */}
                    <Grid size={{ xs: 12, md: 8 }}>
                        <SectionCard title="Plano da semana">
                            <CurrentWeekPlan
                                plano={profile.planoVigente}
                                atletaId={atletaId}
                                atletaNome={profile.nomeAtleta}
                                onGerarPlano={() => navigate('/coach/inbox')}
                                onRevisarPlano={() => navigate('/coach/planos/revisao')}
                                onTreinoEditado={fetchProfile}
                                onEditarProva={() => setProvasOpen(true)}
                                canal={buildWatchChannelFromConexao(profile.conexaoCanal)}
                            />
                        </SectionCard>
                    </Grid>

                    {/* Aderência — 4 colunas */}
                    <Grid size={{ xs: 12, md: 4 }}>
                        <SectionCard title="Aderência (8 semanas)">
                            <AdherenceChart semanas={profile.aderenciaSemanal} />
                        </SectionCard>
                    </Grid>

                    {/* Sinais recentes — 6 colunas */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Sinais recentes">
                            <RecentSignalsPanel sinais={profile.sinaisRecentes} />
                        </SectionCard>
                    </Grid>

                    {/* Sugestões recentes — 6 colunas */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Sugestões recentes">
                            <RecentSuggestionsPanel
                                sugestoes={profile.sugestoesRecentes}
                                onVerTodas={() => navigate('/coach/inbox')}
                                onDecisao={fetchProfile}
                            />
                        </SectionCard>
                    </Grid>

                    {/* Treinos recentes — 6 colunas */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Treinos recentes">
                            <RecentTrainingsPanel realizados={profile.realizadosRecentes ?? []} />
                        </SectionCard>
                    </Grid>

                    {/* Melhores esforços — 6 colunas */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Melhores esforços">
                            <MelhoresEsforcosPanel
                                marcas={profile.melhoresEsforcos}
                                integracaoConectada={profile.melhoresEsforcosIntegracaoConectada}
                                canalGarmin={profile.conexaoCanal?.plataforma?.value === 'GARMIN' && profile.conexaoCanal.ativo}
                            />
                        </SectionCard>
                    </Grid>

                    {/* Provas — 6 colunas (atleta-cadastra-prova, D8) */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Provas">
                            <Button size="small" variant="outlined" onClick={() => setProvasOpen(true)} sx={{ mb: 1.5 }}>
                                Gerenciar provas
                            </Button>
                            <AthleteRacesPanel
                                races={provasVm}
                                loading={provasLoading}
                                error={provasError}
                                acting={cienteActing}
                                onCiente={handleCiente}
                                onRetry={fetchRaces}
                            />
                        </SectionCard>
                    </Grid>

                    {/* Revisão semanal — 6 colunas */}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SectionCard title="Revisão semanal">
                            <WeeklyReviewCard
                                review={revisaoVm}
                                isLoading={revisaoLoading}
                                error={revisaoError}
                                naoDisponivel={revisaoNaoDisponivel}
                                onRetry={fetchRevisao}
                            />
                        </SectionCard>
                    </Grid>

                    {/* Cobrança — só para o proprietário da assessoria (design D8) */}
                    {isProprietario && (
                        <Grid size={12}>
                            <CobrancaAtletaSection athleteId={atletaId} />
                        </Grid>
                    )}
                </Grid>
            ) : null}

            {provasOpen && (
                <ProvasDialog
                    open
                    atletaId={atletaId}
                    atletaNome={profile?.nomeAtleta ?? ''}
                    onClose={() => {
                        setProvasOpen(false);
                        void fetchProfile();
                        void fetchRaces();
                        // A prova pode reabrir o plano; o layout só carrega fila e revisão na montagem.
                        void layoutContext?.reviewFetchPendentes?.();
                        void layoutContext?.refetchQueue?.();
                    }}
                />
            )}

            <KudosDialog
                open={kudosOpen}
                onClose={() => setKudosOpen(false)}
                onSubmit={handleEnviarKudo}
                submitting={enviandoKudo}
                error={mensagemErroKudo(kudoError)}
            />
        </Box>
    );
}
