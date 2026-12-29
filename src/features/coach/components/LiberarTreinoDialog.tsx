import { useState } from 'react';
import { Alert, Button, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, TextField } from '@mui/material';
import { ApiError } from '../../../api/core/ApiError';
import { AtletasService } from '../../../api/services/AtletasService';
import { CoachDialog } from '../../../shared/components/CoachDialog';
import { GHOST_BTN_SX, PRIMARY_BTN_SX } from '../../../shared/components/actionButtonSx';

interface LiberarTreinoDialogProps {
    atletaId: string;
    nome: string;
    onClose: () => void;
    onLiberado: () => void;
}

const mensagemDaRecusa = (erro: unknown): string => {
    const motivo = erro instanceof ApiError && erro.status === 422
        ? (erro.body as { message?: unknown } | undefined)?.message
        : undefined;
    return typeof motivo === 'string' && motivo ? motivo : 'Não foi possível liberar o atleta. Tente novamente.';
};

/** Montado só enquanto aberto: a resposta sobre lesão nunca herda a do atleta anterior. */
export function LiberarTreinoDialog({ atletaId, nome, onClose, onLiberado }: LiberarTreinoDialogProps) {
    const [temLesao, setTemLesao] = useState<'sim' | 'nao' | ''>('');
    const [descricao, setDescricao] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);

    const incompleto = temLesao === '' || (temLesao === 'sim' && !descricao.trim());

    const liberar = async () => {
        setEnviando(true);
        setErro(null);
        try {
            await AtletasService.liberarParaTreino(atletaId, temLesao === 'sim'
                ? { temLesao: true, descricaoLesao: descricao.trim() }
                : { temLesao: false });
            onLiberado();
        } catch (e) {
            setErro(mensagemDaRecusa(e));
            setEnviando(false);
        }
    };

    return (
        <CoachDialog
            open
            onClose={() => { if (!enviando) onClose(); }}
            disableClose={enviando}
            maxWidth="xs"
            title={`Liberar para treino — ${nome}`}
            subtitle="Libera a geração de plano sem esperar o onboarding do atleta."
            actions={
                <>
                    <Button onClick={onClose} disabled={enviando} size="small" sx={GHOST_BTN_SX}>Cancelar</Button>
                    <Button onClick={() => { void liberar(); }} disabled={incompleto || enviando} variant="contained" size="small" sx={PRIMARY_BTN_SX}>
                        {enviando ? 'Liberando...' : 'Liberar'}
                    </Button>
                </>
            }
        >
            <Stack spacing={2}>
                {erro && <Alert severity="error">{erro}</Alert>}
                <FormControl>
                    <FormLabel id="ha-lesao">Há lesão?</FormLabel>
                    <RadioGroup row aria-labelledby="ha-lesao" value={temLesao} onChange={(e) => setTemLesao(e.target.value as 'sim' | 'nao')}>
                        <FormControlLabel value="nao" control={<Radio />} label="Não" />
                        <FormControlLabel value="sim" control={<Radio />} label="Sim" />
                    </RadioGroup>
                </FormControl>
                {temLesao === 'sim' && (
                    <TextField label="Descrição da lesão" value={descricao} onChange={(e) => setDescricao(e.target.value)}
                        required fullWidth multiline minRows={2} size="small" slotProps={{ htmlInput: { maxLength: 1000 } }} />
                )}
            </Stack>
        </CoachDialog>
    );
}
