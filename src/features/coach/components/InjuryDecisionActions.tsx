import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { surface } from '../../../theme/tokens';
import type { AttentionReason } from '../../../types/Coach';
import { useCoachInjuryActions } from '../hooks/useCoachInjuryActions';

export interface InjuryDecisionActionsProps {
  atletaId: string;
  /** Todos os motivos do item: a decisão aparece por motivo, em qualquer posição do `primaryReason` (CA32, CA44). */
  motivos: readonly AttentionReason[];
  /** Chamado depois da confirmação do backend: o Inbox recarrega a fila. */
  onDecidido: (atletaId: string) => void;
}

const ERRO: Record<string, string> = {
  LESAO_REPORTADA_NAO_VISTA: 'O atleta reportou dor ou lesão que você ainda não viu. Dê ciência antes de liberar.',
  SEM_PEDIDO_PENDENTE: 'Este pedido já foi decidido. Recarregue a fila.',
  SEM_LESAO_ATIVA: 'O atleta não tem lesão ativa. Recarregue a fila.',
  GENERICO: 'Não foi possível concluir. Tente de novo.',
};

/**
 * Decisão de lesão no card do Inbox (add-injury-clearance-flow): "Ciente" quando há reporte sem ciência;
 * "Manter restrição" e "Liberar", com observação opcional, quando há pedido de liberação.
 */
export function InjuryDecisionActions({ atletaId, motivos, onDecidido }: InjuryDecisionActionsProps) {
  const { acting, errorCode, darCiencia, manterRestricao, liberar } = useCoachInjuryActions(atletaId);
  const [observacao, setObservacao] = useState('');
  const temReporte = motivos.includes('LESAO_REPORTADA');
  const temPedido = motivos.includes('LIBERACAO_SOLICITADA');
  if (!temReporte && !temPedido) return null;

  const ocupado = acting !== null;
  async function agir(acao: () => Promise<boolean>) {
    if (await acao()) {
      setObservacao('');
      onDecidido(atletaId);
    }
  }

  return (
    <Box data-testid="injury-decision" sx={{ display: 'flex', flexDirection: 'column', gap: 1, pt: 1 }}>
      {temReporte && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          <Typography variant="caption" sx={{ color: surface[400] }}>
            O aviso já vale: os próximos treinos gerados saem em modo seguro. A semana atual não foi alterada; quem mexe nela é você. Ciente tira o atleta da fila, e a lesão continua ativa.
          </Typography>
          <Box>
            <Button variant="contained" size="small" disabled={ocupado} onClick={() => agir(darCiencia)} sx={{ minHeight: 40 }}>
              {acting === 'ciente' ? 'Registrando…' : 'Ciente'}
            </Button>
          </Box>
        </Box>
      )}

      {temPedido && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          <Typography variant="caption" sx={{ color: surface[400] }}>
            O pedido não mudou o plano: ele segue em modo seguro até você decidir. Se liberar, os próximos treinos gerados saem do modo seguro.
          </Typography>
          <TextField
            size="small" multiline minRows={2} fullWidth
            label="Observação (opcional)"
            placeholder="Ex.: retorno gradual, sem tiros nas duas primeiras semanas"
            helperText="Vale para os dois caminhos e fica gravada no registro da lesão."
            value={observacao}
            onChange={(e) => setObservacao(e.target.value.slice(0, 500))}
            disabled={ocupado}
          />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" size="small" disabled={ocupado} onClick={() => agir(() => manterRestricao(observacao))} sx={{ minHeight: 40 }}>
              {acting === 'manter' ? 'Registrando…' : 'Manter restrição'}
            </Button>
            <Button variant="contained" size="small" disabled={ocupado} onClick={() => agir(() => liberar(observacao))} sx={{ minHeight: 40 }}>
              {acting === 'liberar' ? 'Liberando…' : 'Liberar'}
            </Button>
          </Box>
        </Box>
      )}

      {errorCode && <Alert severity={errorCode === 'GENERICO' ? 'error' : 'warning'} variant="outlined">{ERRO[errorCode] ?? ERRO.GENERICO}</Alert>}
    </Box>
  );
}

export default InjuryDecisionActions;
