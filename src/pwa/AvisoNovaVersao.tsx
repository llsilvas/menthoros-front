import { Alert, Button, Snackbar } from '@mui/material';
import { aplicarAtualizacao, dispensarAtualizacao, useVersaoNova } from './atualizacao';

/**
 * No topo, não embaixo: no shell do atleta o rodapé é da `AthleteBottomNav` e do slot de banners.
 * Sem `autoHideDuration` nem fechar por clique fora — sumir sozinho devolveria o problema que o
 * aviso resolve.
 */
export function AvisoNovaVersao() {
  const versaoNova = useVersaoNova();

  return (
    <Snackbar open={versaoNova} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
      <Alert
        severity="info"
        variant="filled"
        action={
          <>
            <Button color="inherit" size="small" onClick={dispensarAtualizacao}>
              Agora não
            </Button>
            <Button color="inherit" size="small" onClick={aplicarAtualizacao}>
              Atualizar
            </Button>
          </>
        }
      >
        Nova versão disponível
      </Alert>
    </Snackbar>
  );
}
