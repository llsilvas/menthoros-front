import { useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { elevation } from '../../../shared/design-tokens';
import { primary, surface, content, backgrounds } from '../../../theme/tokens';
import { Card } from '../../../shared/components/Card';
import type { FeedbackTreinoInput } from '../../../types/AthleteFeedback';

type SinalOpcional = 'nivelDor' | 'nivelFadiga' | 'qualidadeSonoNoiteAnterior' | 'nivelRecuperacao';

const SINAIS: { campo: SinalOpcional; label: string }[] = [
  { campo: 'nivelDor', label: 'Dor' },
  { campo: 'nivelFadiga', label: 'Fadiga' },
  { campo: 'qualidadeSonoNoiteAnterior', label: 'Sono da noite anterior' },
  { campo: 'nivelRecuperacao', label: 'Recuperação' },
];

const NIVEIS = Array.from({ length: 10 }, (_, i) => i + 1);

export interface WorkoutReportStepProps {
  onSubmit: (input: FeedbackTreinoInput) => Promise<void>;
  onSkip: () => void;
  submitting?: boolean;
  error?: string;
}

/**
 * Relato logo depois de "Concluí o treino" (A9): RPE e os quatro sinais, tudo pulável. A
 * conclusão já está gravada; pular não chama nada e o "Como foi?" da Home segue aceitando o relato.
 */
export function WorkoutReportStep({ onSubmit, onSkip, submitting = false, error }: WorkoutReportStepProps) {
  const [rpe, setRpe] = useState<number | null>(null);
  const [sinais, setSinais] = useState<Partial<Record<SinalOpcional, number>>>({});

  const alternarSinal = (campo: SinalOpcional, n: number) =>
    setSinais((atual) => ({ ...atual, [campo]: atual[campo] === n ? undefined : n }));

  const enviar = async () => {
    if (rpe == null) return;
    const escolhidos = Object.fromEntries(Object.entries(sinais).filter(([, v]) => v != null));
    await onSubmit({ percepcaoEsforco: rpe, ...escolhidos });
  };

  return (
    <Card variant="solid" surfaceLevel="panel" padding={2.5} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="subtitle1">Como foi?</Typography>

      <Escala label="Percepção de esforço" valor={rpe} onEscolher={setRpe} />
      {SINAIS.map(({ campo, label }) => (
        <Escala
          key={campo}
          label={label}
          opcional
          valor={sinais[campo] ?? null}
          onEscolher={(n) => alternarSinal(campo, n)}
        />
      ))}

      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Button
          variant="contained" fullWidth disabled={rpe == null || submitting} onClick={enviar}
          sx={{ bgcolor: primary[500], color: elevation.base, minHeight: 48, fontWeight: 700, '&:hover': { bgcolor: primary[400] } }}
        >
          {submitting ? 'Enviando…' : 'Enviar'}
        </Button>
        <Button variant="text" fullWidth onClick={onSkip} disabled={submitting} sx={{ color: surface[400], minHeight: 40 }}>
          Pular
        </Button>
      </Box>
    </Card>
  );
}

interface EscalaProps {
  label: string;
  valor: number | null;
  onEscolher: (n: number) => void;
  opcional?: boolean;
}

function Escala({ label, valor, onEscolher, opcional = false }: EscalaProps) {
  return (
    <Box>
      <Typography variant="body2" sx={{ color: surface[400], mb: 1 }}>
        {opcional ? `${label} (opcional)` : label}
      </Typography>
      <Box role="radiogroup" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {NIVEIS.map((n) => (
          <Box
            key={n}
            component="button"
            type="button"
            role="radio"
            aria-checked={valor === n}
            onClick={() => onEscolher(n)}
            sx={{
              width: 40, height: 40, borderRadius: '50%', border: `1px solid ${valor === n ? primary[500] : content.cardBorder}`,
              bgcolor: valor === n ? primary[500] : content.cardBg,
              color: valor === n ? backgrounds.canvas : surface[200],
              fontWeight: 700, cursor: 'pointer',
            }}
          >
            {n}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default WorkoutReportStep;
