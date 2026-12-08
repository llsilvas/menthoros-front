import { Alert, AlertTitle, Button, Snackbar } from '@mui/material';
import { aplicarAtualizacao, dispensarAtualizacao, useEstadoAtualizacao } from './atualizacao';

/**
 * No topo, não embaixo: no shell do atleta o rodapé é da `AthleteBottomNav` e do slot de banners.
 * Sem `autoHideDuration` nem fechar por clique fora — sumir sozinho devolveria o problema que o
 * aviso resolve.
 *
 * `role="status"` em vez do `alert` padrão do MUI: é anunciado sem interromper o leitor de tela, e
 * o aviso nunca toma o foco. O clique em "Atualizar" é a confirmação do reload, por isso a
 * mensagem pede para salvar antes.
 */
export function AvisoNovaVersao() {
  const { visivel, aplicando, falhou } = useEstadoAtualizacao();

  return (
    <Snackbar open={visivel} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
      <Alert
        role="status"
        severity="info"
        variant="filled"
        action={
          <>
            <Button color="inherit" size="small" disabled={aplicando} onClick={dispensarAtualizacao}>
              Agora não
            </Button>
            <Button color="inherit" size="small" disabled={aplicando} onClick={aplicarAtualizacao}>
              Atualizar
            </Button>
          </>
        }
      >
        <AlertTitle>Nova versão disponível</AlertTitle>
        {aplicando
          ? 'Atualizando…'
          : falhou
            ? 'Não foi possível atualizar. Tente de novo.'
            : 'Salve o que estiver fazendo. A atualização recarregará esta página.'}
      </Alert>
    </Snackbar>
  );
}
