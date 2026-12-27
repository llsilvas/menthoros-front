import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import { elevation } from '../../../shared/design-tokens';
import { radius } from '../../../shared/design-tokens/density';
import { surface } from '../../../theme/tokens';
import { primary } from '../../../theme/tokens';
import { WorkoutProfile } from '../../workout/profile';
import { buildTodayWorkoutProfile, formatAlvoEtapa } from '../adapters/buildTodayWorkoutProfile';
import { tipoTreinoLabel } from '../adapters/homeAdapter';
import { PartialProposalCard } from '../components/PartialProposalCard';
import { PartialWorkoutPanel } from '../components/PartialWorkoutPanel';
import { SkipWorkoutDialog } from '../components/SkipWorkoutDialog';
import { TodaySkippedCard } from '../components/TodaySkippedCard';
import { WorkoutReportStep } from '../components/WorkoutReportStep';
import { useAthleteFeedback } from '../hooks/useAthleteFeedback';
import { useTodayWorkout } from '../hooks/useTodayWorkout';
import { ROUTES } from '../../../constants/routes';
import type { FeedbackTreinoInput } from '../../../types/AthleteFeedback';
import type { ExecucaoParcialInput, MotivoPulo } from '../../../types/AthleteWorkoutToday';

export default function AthleteWorkoutPage() {
  const navigate = useNavigate();
  const {
    treino, loading, error, fetchTreino, pular, pulando, pularError,
    concluir, concluindo, concluirError, declararParcial, declarandoParcial, parcialError,
    confirmProposal, dismissProposal, answeringProposal, proposalError, markProposalShown,
  } = useTodayWorkout();
  const { enviar: enviarRelato, enviando: enviandoRelato, error: relatoError } = useAthleteFeedback();
  const [dialogAberto, setDialogAberto] = useState(false);
  const [parcialAberto, setParcialAberto] = useState(false);
  // Realizado recém-criado pela conclusão: enquanto definido, a tela oferece o relato (A9).
  const [relatoPara, setRelatoPara] = useState<string | null>(null);

  useEffect(() => {
    fetchTreino();
  }, [fetchTreino]);

  const plannedWorkoutId = treino?.id;
  const onProposalShown = useCallback(() => {
    if (plannedWorkoutId) markProposalShown(plannedWorkoutId);
  }, [plannedWorkoutId, markProposalShown]);

  const registrar = () =>
    navigate(ROUTES.ATHLETE_TRAINING_LOG, {
      state: { tipo: treino?.tipoTreino, duracaoMinutos: treino?.duracaoMin },
    });

  const confirmarPulo = async (motivo?: MotivoPulo) => {
    await pular(motivo);
    setDialogAberto(false);
  };

  // Os erros das ações ficam no estado do hook e aparecem na tela; aqui só não deixam a promessa solta.
  const concluirTreino = async () => {
    try {
      const atualizado = await concluir();
      if (atualizado.treinoRealizadoId) setRelatoPara(atualizado.treinoRealizadoId);
    } catch { /* concluirError */ }
  };

  const declarar = async (input: ExecucaoParcialInput) => {
    try {
      await declararParcial(input);
      setParcialAberto(false);
    } catch { /* parcialError */ }
  };

  const enviarRelatoDoTreino = async (input: FeedbackTreinoInput) => {
    if (!relatoPara) return;
    try {
      await enviarRelato(relatoPara, input);
      setRelatoPara(null);
    } catch { /* relatoError */ }
  };

  if (error) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={fetchTreino}>Tentar novamente</Button>}>
          Não foi possível carregar o treino de hoje.
        </Alert>
      </Box>
    );
  }

  if (loading && !treino) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!treino) {
    return (
      <Box sx={{ p: 2, textAlign: 'center', color: surface[400] }}>
        {proposalError && <Alert severity="error" sx={{ mb: 2 }}>{proposalError.message}</Alert>}
        <Typography variant="subtitle1" sx={{ color: surface[200], mb: 1 }}>
          Nenhum treino planejado para hoje
        </Typography>
        <Typography variant="body2">Se fizer algo, registre — conta na semana.</Typography>
        <Button sx={{ mt: 2 }} variant="outlined" onClick={registrar}>Registrar treino</Button>
      </Box>
    );
  }

  if (treino.statusTreino === 'PERDIDO') {
    return (
      <Box sx={{ p: 2 }}>
        <TodaySkippedCard motivoPulo={treino.motivoPulo} semRegistro={!treino.puladoEm} onRegister={registrar} />
      </Box>
    );
  }

  const profile = buildTodayWorkoutProfile(treino.etapas, { zonaAlvo: treino.zonaAlvo });
  const etapas = [...(treino.etapas ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const concluido = treino.statusTreino === 'REALIZADO' || treino.statusTreino === 'CONCLUIDO';
  const parcial = treino.statusTreino === 'PARCIAL';
  // Com uma etapa só não há contagem em (0, 1): o parcial seria 0 (pulo) ou 1 (concluir).
  const podeParcial = etapas.length !== 1;
  const abrirParcial = () => {
    if (etapas.length === 0 && !treino.duracaoMin) void declarar({});
    else setParcialAberto(true);
  };

  return (
    <Box sx={{ minHeight: '100%', bgcolor: elevation.base, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ p: 2, pt: 2.5, display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
          <Typography variant="overline" sx={{ color: surface[400] }}>Hoje</Typography>
          <Typography variant="h3">{tipoTreinoLabel(treino.tipoTreino)}</Typography>
          {treino.descricao && (
            <Typography variant="body1" sx={{ color: surface[300] }}>{treino.descricao}</Typography>
          )}
        </Box>

        {pularError && <Alert severity="error">Não foi possível registrar o pulo. Tente novamente.</Alert>}
        {concluirError && <Alert severity="error">{concluirError.message}</Alert>}

        {relatoPara && (
          <WorkoutReportStep
            onSubmit={enviarRelatoDoTreino}
            onSkip={() => setRelatoPara(null)}
            submitting={enviandoRelato}
            error={relatoError ? 'Não foi possível salvar. Tente novamente.' : undefined}
          />
        )}

        {proposalError && <Alert severity="error">{proposalError.message}</Alert>}

        {treino.partialProposal && !parcialAberto && (
          <PartialProposalCard
            proposal={treino.partialProposal}
            duracaoMin={treino.duracaoMin}
            submitting={answeringProposal || concluindo || pulando || declarandoParcial}
            onShown={onProposalShown}
            onConfirm={({ activityId, fraction }) => void confirmProposal(treino.id, activityId, fraction)}
            onDismiss={() => void dismissProposal(treino.id)}
          />
        )}

        {profile && <WorkoutProfile profile={profile} variant="full" />}

        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {etapas.map((e, i) => {
            const alvo = formatAlvoEtapa(e);
            return (
              <Box
                key={e.blocoId ? `${e.blocoId}-${e.ordem}` : (e.ordem ?? i)}
                data-testid="workout-today-etapa"
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.25, borderBottom: i < etapas.length - 1 ? `1px solid ${surface[700]}` : 'none' }}
              >
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>{e.descricao || e.tipoEtapa}</Typography>
                  {(alvo || e.textoSecundario) && (
                    <Typography variant="body2" sx={{ color: surface[400] }}>
                      {[alvo, e.textoSecundario].filter(Boolean).join(' · ')}
                    </Typography>
                  )}
                </Box>
                {e.duracaoMin != null && (
                  <Typography variant="body1" sx={{ fontFamily: (t) => t.typography.h6.fontFamily, fontWeight: 600 }}>
                    {e.duracaoMin} min
                  </Typography>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>

      {concluido && !relatoPara && (
        <Box data-testid="workout-today-status" sx={{ borderTop: `1px solid ${surface[700]}`, p: 2 }}>
          <Typography variant="h6">Treino concluído</Typography>
        </Box>
      )}

      {parcial && (
        <Box data-testid="workout-today-status" role="status" sx={{ borderTop: `1px solid ${surface[700]}`, p: 2, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Typography variant="h6">Feito em parte</Typography>
          <Typography variant="body2" sx={{ color: surface[400] }}>
            {treino.fracaoExecucao != null
              ? `Você registrou ${Math.round(treino.fracaoExecucao * 100)}% do treino.`
              : 'Execução parcial registrada.'}
          </Typography>
        </Box>
      )}

      {/* Sticky: em treinos de até 4 etapas as ações cabem sem scroll; acima disso, ficam
          fixas no rodapé enquanto o conteúdo rola por baixo (CA2). */}
      {!concluido && !parcial && (
        <Box
          data-testid="workout-today-actions"
          sx={{ position: 'sticky', bottom: 0, bgcolor: elevation.base, borderTop: `1px solid ${surface[700]}`, p: 2, display: 'flex', flexDirection: 'column', gap: 1.25 }}
        >
          {parcialAberto ? (
            <PartialWorkoutPanel
              totalEtapas={etapas.length}
              duracaoMin={treino.duracaoMin}
              onDeclare={declarar}
              onCancel={() => setParcialAberto(false)}
              submitting={declarandoParcial}
              error={parcialError?.message}
            />
          ) : (
            <>
              <Button
                variant="contained"
                fullWidth
                onClick={concluirTreino}
                disabled={concluindo || answeringProposal}
                sx={{ bgcolor: primary[500], color: elevation.base, minHeight: 48, fontWeight: 700, borderRadius: radius.lg, '&:hover': { bgcolor: primary[400] } }}
              >
                Concluí o treino
              </Button>
              {podeParcial && (
                <Button
                  variant="outlined" fullWidth onClick={abrirParcial} disabled={declarandoParcial || answeringProposal}
                  sx={{ borderColor: primary[500], color: primary[400], minHeight: 44, fontWeight: 700, borderRadius: radius.lg }}
                >
                  Fiz só uma parte
                </Button>
              )}
              {parcialError && !parcialAberto && <Alert severity="error">{parcialError.message}</Alert>}
              <Button variant="text" fullWidth onClick={() => setDialogAberto(true)} disabled={answeringProposal} sx={{ color: surface[400], minHeight: 40 }}>
                Não vou conseguir hoje
              </Button>
            </>
          )}
        </Box>
      )}

      <SkipWorkoutDialog
        open={dialogAberto}
        onClose={() => setDialogAberto(false)}
        onConfirm={confirmarPulo}
        submitting={pulando}
        error={pularError ? 'Não foi possível registrar o pulo. Tente novamente.' : undefined}
      />
    </Box>
  );
}
