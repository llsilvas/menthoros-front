import { useEffect, useState } from 'react';
import { Alert, Box, Button, IconButton, TextField, Typography } from '@mui/material';
import { ArrowBack as VoltarIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router';
import { useAthleteHome } from '../../../hooks/useAthleteHome';
import { useAthleteInjury } from '../../../hooks/useAthleteInjury';
import { ROUTES } from '../../../constants/routes';
import { elevation } from '../../../shared/design-tokens';
import { surface, semantic } from '../../../theme/tokens';

const LIMITE = 500;

/**
 * Reporte de dor ou lesão nova (`/athlete/lesao/nova`). Sem lesão ativa a descrição é obrigatória; com
 * lesão ativa (payload da Home, D11) ela é opcional. A confirmação é nesta tela: não há leitura de estado
 * do pedido nesta fatia.
 */
export default function AthleteInjuryReportPage() {
  const navigate = useNavigate();
  const { home, fetchHome } = useAthleteHome();
  const { enviando, error, reportar } = useAthleteInjury();
  const [descricao, setDescricao] = useState('');
  const [enviado, setEnviado] = useState(false);

  useEffect(() => { fetchHome(); }, [fetchHome]);

  const texto = descricao.trim();
  const obrigatoria = home?.temLesao !== true;
  const podeEnviar = !enviando && (!obrigatoria || texto.length > 0);

  async function enviar() {
    if (await reportar(texto || undefined)) setEnviado(true);
  }

  return (
    <Box sx={{ minHeight: '100%', bgcolor: elevation.base, p: 2, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <IconButton aria-label="Voltar ao check-in" onClick={() => navigate(ROUTES.ATHLETE_HOME)} sx={{ minWidth: 44, minHeight: 44 }}>
          <VoltarIcon />
        </IconButton>
        <Typography variant="h5">Senti dor ou lesão nova</Typography>
      </Box>

      {enviado ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Alert severity="success" variant="outlined">
            Seu treinador foi avisado. Os próximos treinos gerados saem em modo seguro; a semana atual só muda se ele ajustar.
          </Alert>
          <Button variant="outlined" onClick={() => navigate(ROUTES.ATHLETE_HOME)} sx={{ minHeight: 48 }}>Voltar para a Home</Button>
        </Box>
      ) : (
        <>
          <TextField
            label="O que você está sentindo?"
            placeholder="Onde dói, desde quando e em que momento aparece."
            helperText={`${obrigatoria ? 'Obrigatório' : 'Opcional'} · até ${LIMITE} caracteres`}
            multiline minRows={4} fullWidth
            value={descricao}
            onChange={(e) => setDescricao(e.target.value.slice(0, LIMITE))}
            slotProps={{ htmlInput: { maxLength: LIMITE } }}
          />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Typography variant="subtitle2">O que acontece ao enviar</Typography>
            <Typography variant="body2" sx={{ color: surface[300] }}>Seu treinador é avisado na hora.</Typography>
            <Typography variant="body2" sx={{ color: surface[300] }}>Os próximos treinos gerados já saem em modo seguro.</Typography>
            <Typography variant="body2" sx={{ color: surface[300] }}>A semana atual só muda se o treinador ajustar.</Typography>
          </Box>

          {error && <Alert severity="error">Não foi possível enviar. Tente de novo.</Alert>}

          <Button
            variant="contained" disabled={!podeEnviar} onClick={enviar}
            sx={{ minHeight: 48, bgcolor: semantic.danger[500], '&:hover': { bgcolor: semantic.danger[700] } }}
          >
            {enviando ? 'Enviando…' : 'Enviar ao treinador'}
          </Button>
          <Typography variant="caption" sx={{ color: surface[400] }}>
            Seu texto é lido pelo treinador e usado para ajustar seus treinos.
          </Typography>
        </>
      )}
    </Box>
  );
}
