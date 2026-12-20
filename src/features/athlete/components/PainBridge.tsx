import { Box, Link, Typography } from '@mui/material';
import { surface, semantic } from '../../../theme/tokens';

export interface PainBridgeProps {
  /** Pergunta que antecede o link, no tom de cada lugar (card do check-in ou feedback do treino). */
  texto: string;
  onClick: () => void;
}

/** Ponte contextual para a tela de reporte: o toque só navega, quem grava é a tela de descrição. */
export function PainBridge({ texto, onClick }: PainBridgeProps) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      <Typography variant="body2" sx={{ color: surface[300] }}>{texto}</Typography>
      <Link component="button" type="button" underline="hover" onClick={onClick} sx={{ color: semantic.danger[500], fontWeight: 600, minHeight: 44 }}>
        Senti dor ou lesão nova →
      </Link>
    </Box>
  );
}

export default PainBridge;
