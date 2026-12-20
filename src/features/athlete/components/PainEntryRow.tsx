import { Box, ButtonBase, Typography } from '@mui/material';
import { ChevronRight as SeguirIcon, ReportProblemOutlined as AlertaIcon } from '@mui/icons-material';
import { elevation } from '../../../shared/design-tokens';
import { radius } from '../../../shared/design-tokens/density';
import { surface, semantic } from '../../../theme/tokens';

export interface PainEntryRowProps {
  onClick: () => void;
  /**
   * `card` (padrão): linha solta, com o cartão próprio. `embutida`: segunda linha de um cartão que já
   * existe (sem cartão próprio, com divisor no topo), como na linha de estado do check-in.
   */
  variante?: 'card' | 'embutida';
}

/**
 * Entrada fixa do sinal de dor na Home (D12, revista em fix-athlete-home-pain-entry-row): uma linha
 * discreta no padrão da linha do check-in, com o vermelho só no ícone e na ação. O vermelho
 * preenchido fica no card com lesão ativa e na tela de descrição.
 */
export function PainEntryRow({ onClick, variante = 'card' }: PainEntryRowProps) {
  const embutida = variante === 'embutida';
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        width: '100%',
        minHeight: 48,
        px: 1.75,
        py: 1.5,
        textAlign: 'left',
        ...(embutida
          ? { borderTop: `1px solid ${surface[700]}` }
          : { bgcolor: elevation.card, border: `1px solid ${surface[700]}`, borderRadius: radius.lg }),
        '&:focus-visible': { outline: `2px solid ${semantic.danger[300]}`, outlineOffset: -2 },
      }}
    >
      <AlertaIcon aria-hidden sx={{ color: semantic.danger[500], fontSize: 20 }} />
      <Typography variant="body1" sx={{ flex: 1, fontWeight: 500 }}>
        Senti dor ou lesão nova
      </Typography>
      {/* Decorativo: o nome acessível do botão é só o rótulo. */}
      <Box aria-hidden sx={{ display: 'flex', alignItems: 'center', color: semantic.danger[300] }}>
        <Typography variant="body2" sx={{ fontWeight: 600, color: 'inherit' }}>Avisar</Typography>
        <SeguirIcon sx={{ fontSize: 18 }} />
      </Box>
    </ButtonBase>
  );
}

export default PainEntryRow;
