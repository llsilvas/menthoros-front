import { Box, Button } from '@mui/material';
import { ReportProblemOutlined as AlertaIcon } from '@mui/icons-material';
import { semantic } from '../../../theme/tokens';

export interface PainEntryRowProps {
  onClick: () => void;
}

/**
 * Entrada fixa do sinal de dor na Home (D12): secundária, contornada, visível com o check-in pendente
 * e com o feito. O vermelho preenchido fica só no card com lesão ativa e na tela de descrição.
 */
export function PainEntryRow({ onClick }: PainEntryRowProps) {
  return (
    <Box sx={{ display: 'flex' }}>
      <Button
        variant="outlined"
        size="small"
        startIcon={<AlertaIcon aria-hidden sx={{ fontSize: 18 }} />}
        onClick={onClick}
        sx={{ minHeight: 44, color: semantic.danger[500], borderColor: semantic.danger[500], flex: 1 }}
      >
        Senti dor ou lesão nova
      </Button>
    </Box>
  );
}

export default PainEntryRow;
