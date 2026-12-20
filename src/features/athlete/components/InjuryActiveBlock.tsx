import { useState } from 'react';
import { Alert, Box, Button, Chip, Typography } from '@mui/material';
import { surface, semantic } from '../../../theme/tokens';
import type { ClearanceSignal } from '../../../types/InjuryClearance';
import { useAthleteInjury } from '../../../hooks/useAthleteInjury';
import { conflictCode } from '../../../utils/injuryConflict';

export interface InjuryActiveBlockProps {
  descricao?: string;
}

export interface InjuryReturnBlockProps {
  onAvisarDor: () => void;
}

const SINAIS: ReadonlyArray<{ tipo: ClearanceSignal; label: string; variant: 'contained' | 'outlined' }> = [
  { tipo: 'SEM_DOR', label: 'Estou sem dor — avisar meu treinador', variant: 'contained' },
  { tipo: 'LIBERADO_MEDICO', label: 'Fui liberado pelo médico', variant: 'outlined' },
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

/** Depois dos cinco sinais, só com lesão ativa: os dois pedidos de volta e o aviso de dor nova. */
export function InjuryReturnBlock({ onAvisarDor }: InjuryReturnBlockProps) {
  const { enviando, error, pedirLiberacao } = useAthleteInjury();
  const [avisado, setAvisado] = useState(false);
  const jaPendente = conflictCode(error) === 'PEDIDO_JA_PENDENTE';

  async function pedir(tipo: ClearanceSignal) {
    if (await pedirLiberacao(tipo)) setAvisado(true);
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="subtitle2">Acha que já pode voltar?</Typography>
        <Typography variant="caption" sx={{ color: surface[400] }}>
          Avise seu treinador. Seu plano só muda depois que ele confirmar.
        </Typography>
        {SINAIS.map(({ tipo, label, variant }) => (
          <Button key={tipo} variant={variant} size="small" disabled={enviando || avisado} onClick={() => pedir(tipo)} sx={{ minHeight: 48 }}>
            {label}
          </Button>
        ))}
        {avisado && <Alert severity="success" variant="outlined">Avisamos seu treinador. Ele vai decidir.</Alert>}
        {jaPendente && <Alert severity="info" variant="outlined">Você já avisou seu treinador. Ele ainda vai decidir.</Alert>}
        {error && !jaPendente && <Alert severity="warning" variant="outlined">Não foi possível avisar seu treinador. Tente de novo.</Alert>}
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Button variant="contained" onClick={onAvisarDor} sx={{ minHeight: 48, bgcolor: semantic.danger[500], '&:hover': { bgcolor: semantic.danger[700] } }}>
          Senti dor ou lesão nova
        </Button>
        <Typography variant="caption" sx={{ color: surface[400] }}>
          Vale na hora: o treinador é avisado e os próximos treinos saem em modo seguro.
        </Typography>
      </Box>
    </Box>
  );
}

export default InjuryActiveBlock;
