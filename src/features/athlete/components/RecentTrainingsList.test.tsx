import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RecentTrainingsList } from './RecentTrainingsList';
import type { TreinoRealizadoDto } from '../../../types/TreinoManual';

const TREINO: TreinoRealizadoDto = {
    id: 't1', dataTreino: '2026-11-04', tipoTreino: 'CONTINUO', duracaoMin: '00:45:00', distanciaKm: 8,
    fonteDados: { value: 'GARMIN', label: 'Garmin Connect' },
    status: { value: 'REALIZADO', label: 'Realizado' },
};

describe('RecentTrainingsList', () => {
    it('treino do Garmin mostra o modelo do dispositivo no selo de fonte (CA8)', () => {
        render(<RecentTrainingsList treinos={[{ ...TREINO, deviceName: 'Forerunner 970' }]} />);
        expect(screen.getByText('Garmin Forerunner 970')).toBeInTheDocument();
    });

    it('Garmin sem modelo mostra só "Garmin"; outra fonte mantém o rótulo dela', () => {
        render(<RecentTrainingsList treinos={[
            { ...TREINO, deviceName: 'unknown' },
            { ...TREINO, id: 't2', fonteDados: { value: 'STRAVA', label: 'Strava' } },
        ]} />);
        expect(screen.getByText('Garmin')).toBeInTheDocument();
        expect(screen.getByText('Strava')).toBeInTheDocument();
    });

    describe('vínculo com o treino planejado (fix-athlete-activity-link-visibility)', () => {
        it('vinculada mostra data e tipo do planejado (A1, A5, N4)', () => {
            render(<RecentTrainingsList treinos={[{
                ...TREINO, planLink: { state: 'LINKED', plannedDate: '2026-11-03', plannedType: 'INTERVALADO' },
            }]} />);
            expect(screen.getByText('Treino planejado: Intervalado · 3 de nov')).toBeInTheDocument();
        });

        it('vinculada sem data ou tipo não quebra e diz só que está vinculada (M3)', () => {
            render(<RecentTrainingsList treinos={[{ ...TREINO, planLink: { state: 'LINKED' } }]} />);
            expect(screen.getByText('Vinculada ao treino planejado')).toBeInTheDocument();
        });

        it('vinculada com data malformada ou tipo sem rótulo cai no texto genérico sem quebrar a lista', () => {
            render(<RecentTrainingsList treinos={[
                { ...TREINO, planLink: { state: 'LINKED', plannedDate: '', plannedType: 'CONTINUO' } },
                { ...TREINO, id: 't2', planLink: { state: 'LINKED', plannedDate: '2026-11-03', plannedType: 'NOVO_TIPO' as never } },
            ]} />);
            expect(screen.getAllByText('Vinculada ao treino planejado')).toHaveLength(2);
            expect(screen.queryByText(/NOVO_TIPO/)).not.toBeInTheDocument();
        });

        it('não vinculada mostra o estado e a orientação ao treinador, sem botão (A2, A8)', () => {
            render(<RecentTrainingsList treinos={[{ ...TREINO, planLink: { state: 'UNLINKED' } }]} />);
            expect(screen.getByText('Não vinculada ao treino planejado do dia')).toBeInTheDocument();
            expect(screen.getByText(/fale com seu treinador/i)).toBeInTheDocument();
            expect(screen.queryByRole('button')).not.toBeInTheDocument();
        });

        it('sem planLink não mostra nada sobre vínculo (A6, N2, N6, N7, ordem de deploy)', () => {
            render(<RecentTrainingsList treinos={[TREINO]} />);
            expect(screen.queryByText(/planejado/i)).not.toBeInTheDocument();
            expect(screen.queryByText(/vinculada/i)).not.toBeInTheDocument();
        });

        it('nenhum texto reproduz estado interno de conciliação (A7)', () => {
            const { container } = render(<RecentTrainingsList treinos={[
                { ...TREINO, planLink: { state: 'UNLINKED' } },
                { ...TREINO, id: 't2', planLink: { state: 'LINKED', plannedDate: '2026-11-03', plannedType: 'CONTINUO' } },
            ]} />);
            for (const interno of ['NAO_PLANEJADO', 'AMBIGUO', 'PENDENTE', 'VINCULADO_AUTOMATICO', 'VINCULADO_MANUAL', 'UNLINKED', 'LINKED']) {
                expect(container.textContent).not.toContain(interno);
            }
        });
    });
});
