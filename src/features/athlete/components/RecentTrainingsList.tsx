import { Box, Chip, Typography } from '@mui/material';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { PlanLinkDto, TreinoRealizadoDto } from '../../../types/TreinoManual';
import { TIPO_TREINO_LABELS } from '../../../types/TreinoManual';
import { glassSx, surface, primary } from '../../../theme/tokens';
import { rotuloGarmin } from '../../../utils/rotuloGarmin';

interface RecentTrainingsListProps {
    treinos: TreinoRealizadoDto[];
}

function duracaoLabel(duracaoMin: string | null | undefined): string {
    if (!duracaoMin || !duracaoMin.includes(':')) return duracaoMin ?? '—';
    const parts = duracaoMin.split(':').map(Number);
    if (parts.length === 3 && parts[0] > 0) {
        return `${parts[0]}h${parts[1].toString().padStart(2, '0')}`;
    }
    const totalMin = parts.length === 3
        ? parts[0] * 60 + parts[1]
        : parts[0];
    return `${totalMin} min`;
}

export function RecentTrainingsList({ treinos }: RecentTrainingsListProps) {
    if (treinos.length === 0) {
        return (
            <Box
                sx={{
                    ...glassSx,
                    borderRadius: 2,
                    p: 3,
                    textAlign: 'center',
                }}
            >
                <Typography sx={{ color: surface[400], fontSize: '0.9rem' }}>
                    Nenhum treino registrado nos últimos 7 dias.
                </Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {treinos.map((t) => (
                <Box
                    key={t.id}
                    sx={{
                        ...glassSx,
                        borderRadius: 2,
                        p: 2,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                    }}
                >
                    {/* Linha superior: tipo + data + badge de fonte */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography sx={{ color: surface[50], fontWeight: 700, fontSize: '0.9rem', flex: 1 }}>
                            {TIPO_TREINO_LABELS[t.tipoTreino] ?? t.tipoTreino}
                        </Typography>
                        {t.fonteDados && (
                            <Chip
                                label={t.fonteDados.value === 'GARMIN' ? rotuloGarmin(t.deviceName) : t.fonteDados.label}
                                size="small"
                                sx={{
                                    bgcolor: `${primary[500]}1F`,
                                    color: primary[500],
                                    fontWeight: 700,
                                    fontSize: '0.7rem',
                                    height: 20,
                                }}
                            />
                        )}
                        <Typography sx={{ color: surface[400], fontSize: '0.78rem' }}>
                            {format(parseISO(t.dataTreino), "d 'de' MMM", { locale: ptBR })}
                        </Typography>
                    </Box>

                    {/* Linha inferior: métricas */}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                        <MetricChip label="Duração" value={duracaoLabel(t.duracaoMin)} />
                        {t.distanciaKm != null && (
                            <MetricChip label="Dist." value={`${t.distanciaKm} km`} />
                        )}
                        {t.percepcaoEsforco != null && (
                            <MetricChip label="RPE" value={String(t.percepcaoEsforco)} />
                        )}
                        {t.tssCalculado != null && (
                            <MetricChip label="TSS" value={String(t.tssCalculado)} />
                        )}
                    </Box>

                    {t.planLink && <PlanLinkLine link={t.planLink} />}
                </Box>
            ))}
        </Box>
    );
}

function PlanLinkLine({ link }: { link: PlanLinkDto }) {
    if (link.state === 'UNLINKED') {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                <Typography sx={{ color: surface[200], fontSize: '0.8rem', fontWeight: 600 }}>
                    Não vinculada ao treino planejado do dia
                </Typography>
                <Typography sx={{ color: surface[400], fontSize: '0.75rem' }}>
                    Se esta atividade era o treino do plano, fale com seu treinador.
                </Typography>
            </Box>
        );
    }
    // Data malformada ou tipo sem rótulo não podem derrubar a lista nem mostrar o enum cru.
    const data = link.plannedDate ? parseISO(link.plannedDate) : null;
    const rotulo = link.plannedType ? TIPO_TREINO_LABELS[link.plannedType] : undefined;
    const texto = data && isValid(data) && rotulo
        ? `Treino planejado: ${rotulo} · ${format(data, "d 'de' MMM", { locale: ptBR })}`
        : 'Vinculada ao treino planejado';
    return (
        <Typography sx={{ color: surface[200], fontSize: '0.8rem', fontWeight: 600 }}>
            {texto}
        </Typography>
    );
}

function MetricChip({ label, value }: { label: string; value: string }) {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            <Typography sx={{ color: surface[400], fontSize: '0.68rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>
                {label}
            </Typography>
            <Typography sx={{ color: surface[200], fontSize: '0.85rem', fontWeight: 700 }}>
                {value}
            </Typography>
        </Box>
    );
}
