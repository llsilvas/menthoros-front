import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { elevation } from '../../../shared/design-tokens';
import { primary, surface } from '../../../theme/tokens';
import type { ExecucaoParcialInput } from '../../../types/AthleteWorkoutToday';

export interface PartialWorkoutPanelProps {
  /** Etapas do planejado; 0 quando o treino não tem etapas (vale a duração). */
  totalEtapas: number;
  duracaoMin?: number;
  onDeclare: (input: ExecucaoParcialInput) => Promise<void>;
  onCancel: () => void;
  submitting?: boolean;
  error?: string;
}

/**
 * Declaração de parcial (A3, D17). Com etapas, um toque na contagem declara — mesmo custo de
 * "Concluí". Só oferece valores em (0, 1): 0 é "Não vou conseguir hoje" e o total é "Concluí".
 */
export function PartialWorkoutPanel({ totalEtapas, duracaoMin, onDeclare, onCancel, submitting = false, error }: PartialWorkoutPanelProps) {
  const [minutos, setMinutos] = useState('');
  const feitos = Number(minutos);
  const minutosValidos = minutos !== '' && Number.isInteger(feitos) && feitos > 0 && feitos < (duracaoMin ?? 0);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }} data-testid="workout-today-partial">
      {totalEtapas > 0 ? (
        <>
          <Typography variant="body2" sx={{ color: surface[300] }}>Quantas etapas você concluiu?</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {Array.from({ length: totalEtapas - 1 }, (_, i) => i + 1).map((n) => (
              <Button
                key={n} variant="outlined" disabled={submitting}
                onClick={() => onDeclare({ etapasConcluidas: n })}
                sx={{ borderColor: primary[500], color: primary[400], minHeight: 44, fontWeight: 700 }}
              >
                {n} de {totalEtapas}
              </Button>
            ))}
          </Box>
        </>
      ) : (
        <>
          <Typography variant="body2" sx={{ color: surface[300] }}>Quantos minutos você fez?</Typography>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextField
              type="number" size="small" label="Minutos feitos" value={minutos}
              onChange={(e) => setMinutos(e.target.value)}
              slotProps={{ htmlInput: { min: 1, max: (duracaoMin ?? 1) - 1, inputMode: 'numeric' } }}
              helperText={duracaoMin != null ? `de ${duracaoMin} min` : undefined}
              sx={{ flex: 1 }}
            />
            <Button
              variant="contained" disabled={!minutosValidos || submitting}
              onClick={() => onDeclare({ duracaoFeitaMin: feitos })}
              sx={{ bgcolor: primary[500], color: elevation.base, minHeight: 40, fontWeight: 700, '&:hover': { bgcolor: primary[400] } }}
            >
              Salvar
            </Button>
          </Box>
        </>
      )}

      {error && <Alert severity="error">{error}</Alert>}

      <Button variant="text" fullWidth onClick={onCancel} disabled={submitting} sx={{ color: surface[400], minHeight: 40 }}>
        Cancelar
      </Button>
    </Box>
  );
}

export default PartialWorkoutPanel;
