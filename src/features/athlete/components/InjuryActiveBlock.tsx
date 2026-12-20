import { useState } from 'react';
import { Alert, Box, Button, Chip, Typography } from '@mui/material';
import { surface, semantic } from '../../../theme/tokens';
import type { ClearanceSignal } from '../../../types/InjuryClearance';
import { useAthleteInjury } from '../../../hooks/useAthleteInjury';
import { conflictCode } from '../../../utils/injuryConflict';

export interface InjuryActiveBlockProps {
  descricao?: string;
}

const SINAIS: ReadonlyArray<{ tipo: ClearanceSignal; label: string; variant: 'contained' | 'outlined' }> = [
  { tipo: 'SEM_DOR', label: 'Estou sem dor', variant: 'contained' },
  { tipo: 'LIBERADO_MEDICO', label: 'Médico liberou', variant: 'outlined' },
];

/**
 * "Lesão em acompanhamento" no topo do check-in (D11): só aparece com lesão ativa no payload da Home.
 * Aviso apenas — o plano não muda até o treinador decidir; o ajuste de carga é dele.
 */
export function InjuryActiveBlock({ descricao }: InjuryActiveBlockProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="subtitle1">Lesão em acompanhamento</Typography>
        <Chip size="small" label="MODO SEGURO" sx={{ color: semantic.warning[500], borderColor: semantic.warning[500] }} variant="outlined" />
      </Box>
      {descricao && <Typography variant="body2" sx={{ color: surface[200] }}>{descricao}</Typography>}
      <Typography variant="caption" sx={{ color: surface[400] }}>
        Nada muda no seu plano até o treinador decidir. O ajuste de carga é dele.
      </Typography>
    </Box>
  );
}

/**
 * Depois dos cinco sinais, só com lesão ativa: os dois pedidos de volta, lado a lado. O aviso de dor
 * nova não fica mais aqui: é a última linha do card (`PainEntryRow`), para não aparecer duas vezes.
 */
export function InjuryReturnBlock() {
  const { enviando, error, pedirLiberacao } = useAthleteInjury();
  const [avisado, setAvisado] = useState(false);
  const jaPendente = conflictCode(error) === 'PEDIDO_JA_PENDENTE';

  async function pedir(tipo: ClearanceSignal) {
    if (await pedirLiberacao(tipo)) setAvisado(true);
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="subtitle2">Acha que já pode voltar?</Typography>
      <Typography variant="caption" sx={{ color: surface[400] }}>
        Avise seu treinador. Seu plano só muda depois que ele confirmar.
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
        {SINAIS.map(({ tipo, label, variant }) => (
          <Button key={tipo} variant={variant} size="small" disabled={enviando || avisado} onClick={() => pedir(tipo)} sx={{ minHeight: 48 }}>
            {label}
          </Button>
        ))}
      </Box>
      {avisado && <Alert severity="success" variant="outlined">Avisamos seu treinador. Ele vai decidir.</Alert>}
      {jaPendente && <Alert severity="info" variant="outlined">Você já avisou seu treinador. Ele ainda vai decidir.</Alert>}
      {error && !jaPendente && <Alert severity="warning" variant="outlined">Não foi possível avisar seu treinador. Tente de novo.</Alert>}
    </Box>
  );
}

export default InjuryActiveBlock;
