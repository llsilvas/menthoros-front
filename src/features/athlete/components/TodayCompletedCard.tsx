import { Box, Typography } from '@mui/material';
import { surface, primary } from '../../../theme/tokens';
import { Card } from '../../../shared/components/Card';
import { SENSACAO_LABELS, type Sensacao } from '../../../types/AthleteFeedback';
import type { AthleteRealizadoHoje } from '../../../types/AthleteHome';
import { tipoTreinoLabel } from '../adapters/homeAdapter';
import type { WorkoutAnalysisView } from '../adapters/buildWorkoutAnalysisView';
import { WorkoutAnalysisCard } from './WorkoutAnalysisCard';
import { WorkoutVerdictChip } from './WorkoutVerdictChip';
import { FonteAttribution } from '../../../components/common/FonteAttribution';
import { ShareWorkoutButton } from './share/ShareWorkoutButton';
import { PainBridge } from './PainBridge';

export interface TodayCompletedCardProps {
  realizado: AthleteRealizadoHoje;
  sensacoes?: Sensacao[];
  comentario?: string;
  /** Análise de IA do mesmo treino (pending/done); ausente, o card fica só com o resumo. */
  analysisView?: WorkoutAnalysisView | null;
  /** Ponte "Quer explicar para seu treinador?": só com `DOR` já salva no feedback (CA30, CA42). */
  onAvisarDor?: () => void;
}

/** Resumo do dia quando o feedback já foi respondido (D1, estado FEITO). */
export function TodayCompletedCard({ realizado, sensacoes = [], comentario, analysisView, onAvisarDor }: TodayCompletedCardProps) {
  return (
    <Card
      variant="solid"
      surfaceLevel="panel"
      padding={2.5}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="overline" sx={{ color: surface[400] }}>Treino feito</Typography>
        {analysisView?.verdict && <WorkoutVerdictChip verdict={analysisView.verdict} />}
      </Box>
      <Typography variant="h4">{tipoTreinoLabel(realizado.tipoTreino)}</Typography>
      <FonteAttribution fonteDados={realizado.fonteDados} deviceName={realizado.deviceName} />
      {!analysisView && (
        <Typography variant="body2" sx={{ color: surface[400] }}>
          {[
            realizado.duracaoMin != null ? `${realizado.duracaoMin} min` : null,
            realizado.percepcaoEsforco != null ? `RPE ${realizado.percepcaoEsforco}/10` : null,
          ].filter(Boolean).join(' · ')}
        </Typography>
      )}
      {sensacoes.length > 0 && (
        <Typography variant="body2" sx={{ color: primary[400] }}>
          {sensacoes.map((s) => SENSACAO_LABELS[s]).join(', ')}
        </Typography>
      )}
      {onAvisarDor && sensacoes.includes('DOR') && (
        <PainBridge texto="Quer explicar para seu treinador?" onClick={onAvisarDor} />
      )}
      {comentario && (
        <Typography variant="body2" sx={{ color: surface[300], fontStyle: 'italic' }}>{comentario}</Typography>
      )}
      {analysisView && <WorkoutAnalysisCard view={analysisView} embedded />}
      <ShareWorkoutButton treinoRealizadoId={realizado.id} />
    </Card>
  );
}

export default TodayCompletedCard;
