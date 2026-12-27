import { useEffect } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { elevation } from '../../../shared/design-tokens';
import { radius } from '../../../shared/design-tokens/density';
import { primary, surface } from '../../../theme/tokens';
import type { PartialProposal } from '../../../types/AthleteWorkoutToday';

interface PartialProposalCardProps {
  proposal: PartialProposal;
  duracaoMin?: number;
  submitting: boolean;
  onShown: () => void;
  onConfirm: (proposal: PartialProposal) => void;
  onDismiss: () => void;
}

/** Proposta de parcial a partir da atividade importada do dia; nada muda sem o atleta confirmar. */
export function PartialProposalCard({ proposal, duracaoMin, submitting, onShown, onConfirm, onDismiss }: PartialProposalCardProps) {
  useEffect(() => {
    onShown();
  }, [proposal.activityId, onShown]);

  return (
    <Box
      data-testid="partial-proposal"
      sx={{ border: `1px solid ${surface[700]}`, borderRadius: radius.lg, p: 2, display: 'flex', flexDirection: 'column', gap: 1.25 }}
    >
      <Typography variant="body1" sx={{ fontWeight: 600 }}>
        Seu relógio registrou {proposal.doneDurationMin} de {duracaoMin} min ({Math.round(proposal.fraction * 100)}%)
      </Typography>
      <Button
        variant="contained" fullWidth onClick={() => onConfirm(proposal)} disabled={submitting}
        sx={{ bgcolor: primary[500], color: elevation.base, minHeight: 44, fontWeight: 700, borderRadius: radius.lg, '&:hover': { bgcolor: primary[400] } }}
      >
        Confirmar
      </Button>
      <Button variant="text" fullWidth onClick={onDismiss} disabled={submitting} sx={{ color: surface[400], minHeight: 40 }}>
        Não registrar como parcial
      </Button>
    </Box>
  );
}
