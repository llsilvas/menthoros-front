import { Box, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { PRIMARY_CAUSE_LABEL, type AnaliseWorkout } from '../../../types/AnaliseWorkout';
import { aiHighlight, primary, semantic, surface } from '../../../theme/tokens';
import type { AnaliseTreinoRealizadoState } from '../hooks/useAnaliseTreinoRealizado';
import { EYEBROW_SX, MONO } from './execucaoEstilos';

interface ExecucaoAnaliseBannerProps {
    analise: AnaliseTreinoRealizadoState;
}

function Nota({ texto }: { texto: string }) {
    return (
        <Box sx={{ px: 2, py: 1.5, borderRadius: 2, border: `1px dashed ${surface[600]}`, display: 'flex', alignItems: 'center', gap: 1 }}>
            <AccessTimeIcon sx={{ fontSize: 16, color: surface[400] }} />
            <Typography sx={{ fontSize: '0.8125rem', color: surface[400] }}>{texto}</Typography>
        </Box>
    );
}

/**
 * Por que nada chegou ao atleta, no vocabulário de treinador e suporte (Q3). `null` quando o bloco
 * foi publicado ou a análise é anterior ao desfecho (N2): aí vale o que foi enviado, como antes.
 */
function textosDoDesfecho(data: AnaliseWorkout): string[] | null {
    switch (data.atletaDesfecho) {
        case 'BLOQUEADO':
            return [
                `Retorno ao atleta bloqueado${data.atletaBloqueadoMotivo ? ` (motivo: ${data.atletaBloqueadoMotivo})` : ''}`,
                ...(data.atletaMensagemRetida ? ['Mensagem ao atleta retida por sugerir mudança de plano'] : []),
            ];
        case 'VAZIO':
            return ['A IA não gerou retorno ao atleta neste treino (vazio)'];
        case 'FALHA':
            return ['Falha ao gerar o retorno ao atleta neste treino'];
        default:
            return null;
    }
}

/**
 * Banner da análise da IA (CA5–CA7). Falha ou carregando não ocupam espaço: o resto da tela segue.
 * Mostra as duas leituras abertas: a técnica (só o treinador vê) e o retorno que o atleta recebeu.
 */
export function ExecucaoAnaliseBanner({ analise }: ExecucaoAnaliseBannerProps) {
    if (analise.status === 'processando') return <Nota texto="Análise da IA em andamento" />;
    if (analise.status === 'indisponivel') return <Nota texto="Análise da IA indisponível para este treino no momento" />;
    if (analise.status === 'semRpe') return <Nota texto="A análise da IA depende do RPE do atleta" />;
    if (analise.status === 'foraDaJanela') return <Nota texto="Fora da janela de análise" />;
    if (analise.status === 'falhou') return <Nota texto="Análise da IA falhou neste treino" />;
    if (analise.status !== 'pronta' || !analise.data) return null;

    const { primaryCause: causa, executionScore, summary, recommendation } = analise.data;
    const textosAtleta = [
        analise.data.atletaReconhecimento,
        analise.data.atletaComoFoi,
        analise.data.atletaEsforco,
        analise.data.atletaProximoTreino,
    ].filter((texto): texto is string => Boolean(texto));
    const desfechoAtleta = textosDoDesfecho(analise.data);
    const corCausa = causa === 'NORMAL' ? semantic.success[500] : semantic.warning[500];
    return (
        <Box
            data-testid="execucao-analise-banner"
            sx={{ p: 2, borderRadius: 2, border: `1px solid ${aiHighlight.border}`, bgcolor: aiHighlight.bg, display: 'flex', flexDirection: 'column', gap: 1.25 }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, ...EYEBROW_SX, color: primary[500] }}>
                        <AutoAwesomeIcon sx={{ fontSize: 14 }} /> Análise da IA
                    </Box>
                    {causa && (
                        <Box sx={{ px: 1, height: 22, display: 'inline-flex', alignItems: 'center', borderRadius: '4px', border: `1px solid ${corCausa}`, fontSize: '0.75rem', fontWeight: 700, color: corCausa }}>
                            {PRIMARY_CAUSE_LABEL[causa]}
                        </Box>
                    )}
                </Box>
                {executionScore != null && (
                    <Typography sx={{ fontSize: '0.75rem', color: surface[400] }}>
                        Nota de execução{' '}
                        <Box component="span" sx={{ fontFamily: MONO, fontWeight: 700, color: surface[50] }}>{executionScore}/10</Box>
                    </Typography>
                )}
            </Box>
            <Box data-testid="execucao-analise-treinador" sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Typography sx={EYEBROW_SX}>Para o treinador</Typography>
                {summary && <Typography sx={{ fontSize: '0.875rem', lineHeight: 1.43, fontWeight: 600, color: surface[50] }}>{summary}</Typography>}
                {recommendation && (
                    <Typography sx={{ fontSize: '0.75rem', lineHeight: 1.4, color: surface[200] }}>
                        <Box component="strong" sx={{ color: primary[500], fontWeight: 600 }}>Recomendação:</Box> {recommendation}
                    </Typography>
                )}
            </Box>
            <Box
                data-testid="execucao-analise-atleta"
                sx={{ pt: 1.25, borderTop: `1px dashed ${aiHighlight.border}`, display: 'flex', flexDirection: 'column', gap: 0.75 }}
            >
                <Typography sx={EYEBROW_SX}>Enviado ao atleta</Typography>
                {desfechoAtleta ? (
                    desfechoAtleta.map((texto) => (
                        <Typography key={texto} sx={{ fontSize: '0.8125rem', color: surface[400] }}>
                            {texto}
                        </Typography>
                    ))
                ) : textosAtleta.length > 0 ? (
                    textosAtleta.map((texto, idx) => (
                        <Typography key={`atleta-${idx}`} sx={{ fontSize: '0.8125rem', lineHeight: 1.5, color: surface[200] }}>
                            {texto}
                        </Typography>
                    ))
                ) : (
                    <Typography sx={{ fontSize: '0.8125rem', color: surface[400] }}>
                        Nenhum retorno foi enviado ao atleta neste treino
                    </Typography>
                )}
            </Box>
        </Box>
    );
}
