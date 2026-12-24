import { Button, Typography } from '@mui/material';
import { surface, primary } from '../../../theme/tokens';
import { Card } from '../../../shared/components/Card';
import { MOTIVO_PULO_LABELS, type MotivoPulo } from '../../../types/AthleteWorkoutToday';

export interface TodaySkippedCardProps {
  motivoPulo?: string;
  /** PERDIDO sem declaração (encerramento de domingo): não foi o atleta que pulou (E7). */
  semRegistro?: boolean;
  onRegister: () => void;
}

/** Hero quando o atleta pulou o treino de hoje (D1, estado PULADO) ou quando ele ficou sem registro. */
export function TodaySkippedCard({ motivoPulo, semRegistro = false, onRegister }: TodaySkippedCardProps) {
  const label = motivoPulo && motivoPulo in MOTIVO_PULO_LABELS ? MOTIVO_PULO_LABELS[motivoPulo as MotivoPulo] : null;
  const texto = semRegistro
    ? 'A semana fechou e este treino ficou em aberto. Se você treinou, registre — conta na semana.'
    : label ? `Motivo: ${label}. Seu coach vê isso no plano da semana.` : 'Seu coach vê isso no plano da semana.';

  return (
    <Card
      variant="solid"
      surfaceLevel="panel"
      padding={2.5}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}
    >
      <Typography variant="h4">{semRegistro ? 'Treino de hoje sem registro' : 'Hoje você pulou'}</Typography>
      <Typography variant="body2" sx={{ color: surface[400] }}>{texto}</Typography>
      <Button
        variant="outlined" onClick={onRegister}
        sx={{ borderColor: primary[500], color: primary[400], minHeight: 44, fontWeight: 700 }}
      >
        {semRegistro ? 'Registrar treino' : 'Registrar mesmo assim'}
      </Button>
    </Card>
  );
}

export default TodaySkippedCard;
