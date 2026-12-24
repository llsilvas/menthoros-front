import { describe, expect, it } from 'vitest';
import { buildWorkoutAnalysisView } from './buildWorkoutAnalysisView';
import { effortColor } from '../../../shared/theme/workoutColors';
import type { AthleteWorkoutAnalysis } from '../../../types/AthleteWorkoutAnalysis';

const completa: AthleteWorkoutAnalysis = {
    status: 'COMPLETED',
    analyzedAt: '2026-08-30T12:00:00Z',
    reconhecimento: 'Você segurou o ritmo nos dois blocos.',
    comoFoi: 'Saiu como planejado.',
    esforco: 'Pesou um pouco mais que o esperado.',
    proximoTreino: 'Capriche no sono hoje.',
    executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 },
    planejado: { duracaoMin: 61, distanciaKm: 11, rpeEsperado: 6 },
};

describe('buildWorkoutAnalysisView', () => {
    it('treino do Garmin traz a atribuição com o modelo; outras fontes, nenhuma (CA8)', () => {
        const garmin = buildWorkoutAnalysisView({
            ...completa,
            executado: { ...completa.executado, fonteDados: { value: 'GARMIN', label: 'Garmin Connect' }, deviceName: 'Forerunner 970' },
        });
        const icu = buildWorkoutAnalysisView({
            ...completa,
            executado: { ...completa.executado, fonteDados: { value: 'INTERVALS_ICU', label: 'intervals.icu' } },
        });

        expect(garmin.attribution).toBe('Garmin Forerunner 970');
        expect(icu.attribution).toBeUndefined();
        expect(buildWorkoutAnalysisView(completa).attribution).toBeUndefined();
    });

    it('prescrição em revisão: propaga o aviso e nada de plano nem veredito (N7l)', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            planejado: undefined,
            veredito: undefined,
            prescricaoEmRevisao: true,
        });

        expect(view.prescricaoEmRevisao).toBe(true);
        expect(view.planLine).toBeUndefined();
        expect(view.verdict).toBeNull();
    });

    it('prescrição em revisão com planejado e veredito no DTO: o adapter não deixa vazar a comparação', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            veredito: 'ABAIXO_DO_PLANO',
            prescricaoEmRevisao: true,
        });

        expect(view.prescricaoEmRevisao).toBe(true);
        expect(view.planLine).toBeUndefined();
        expect(view.verdict).toBeNull();
    });

    it('sem revisão o aviso fica desligado', () => {
        expect(buildWorkoutAnalysisView(completa).prescricaoEmRevisao).toBe(false);
    });

    it('done: quatro textos e chip do RPE', () => {
        const view = buildWorkoutAnalysisView(completa);

        expect(view.status).toBe('done');
        expect(view.comoFoi).toBe('Saiu como planejado.');
        expect(view.rpeChipLabel).toBe('RPE 7/10 · Difícil');
    });

    it('metrics: três itens formatados com unidade, na ordem duração/distância/RPE', () => {
        const view = buildWorkoutAnalysisView(completa);

        expect(view.metrics.map((m) => m.text)).toEqual(['58 min', '11,2 km', 'RPE 7/10']);
    });

    it('plan line: aparece quando algum número difere do plano', () => {
        const view = buildWorkoutAnalysisView(completa);

        expect(view.planLine).toBe('plano 61 min · 11,0 km · RPE esperado 6/10');
    });

    it('plan line: ausente quando todos os números batem com o plano', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            executado: { duracaoMin: 61, distanciaKm: 11, rpe: 6 },
        });

        expect(view.planLine).toBeUndefined();
    });

    it('plan line: ausente quando a distância bate no valor formatado, mesmo com floats diferentes', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            executado: { duracaoMin: 61, distanciaKm: 11.04, rpe: 6 },
            planejado: { duracaoMin: 61, distanciaKm: 11.01, rpeEsperado: 6 },
        });

        expect(view.planLine).toBeUndefined();
    });

    it('plan line: ausente quando não há planejado', () => {
        const view = buildWorkoutAnalysisView({ ...completa, planejado: undefined });

        expect(view.planLine).toBeUndefined();
    });

    it('rpe color: alerta (effortColor) quando RPE informado > esperado', () => {
        const view = buildWorkoutAnalysisView(completa); // rpe 7 > esperado 6

        const rpeItem = view.metrics.find((m) => m.key === 'rpe');
        expect(rpeItem?.color).toBe(effortColor(7));
    });

    it('rpe color: sem alerta quando RPE informado == esperado', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            executado: { ...completa.executado, rpe: 6 },
        });

        const rpeItem = view.metrics.find((m) => m.key === 'rpe');
        expect(rpeItem?.color).toBeUndefined();
    });

    it('rpe color: sem alerta quando RPE informado < esperado', () => {
        const view = buildWorkoutAnalysisView({
            ...completa,
            executado: { ...completa.executado, rpe: 4 },
        });

        const rpeItem = view.metrics.find((m) => m.key === 'rpe');
        expect(rpeItem?.color).toBeUndefined();
    });

    it('rpe color: sem alerta quando não há esperado para comparar', () => {
        const view = buildWorkoutAnalysisView({ ...completa, planejado: undefined });

        const rpeItem = view.metrics.find((m) => m.key === 'rpe');
        expect(rpeItem?.color).toBeUndefined();
    });

    it('pending: sem textos, com os números do executado', () => {
        const view = buildWorkoutAnalysisView({
            status: 'PENDING',
            executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 },
        });

        expect(view.status).toBe('pending');
        expect(view.comoFoi).toBeUndefined();
        expect(view.metrics.map((m) => m.text)).toEqual(['58 min', '11,2 km', 'RPE 7/10']);
    });

    it('sem RPE: sem chip e sem item de RPE nas métricas', () => {
        const view = buildWorkoutAnalysisView({
            status: 'PENDING',
            executado: { duracaoMin: 40 },
        });

        expect(view.rpeChipLabel).toBeUndefined();
        expect(view.metrics.map((m) => m.key)).toEqual(['duracao']);
    });

    describe('verdict', () => {
        it('DENTRO_DO_PLANO: label "Dentro do plano" e tom success', () => {
            const view = buildWorkoutAnalysisView({ ...completa, veredito: 'DENTRO_DO_PLANO' });

            expect(view.verdict).toEqual({ label: 'Dentro do plano', tone: 'success' });
        });

        it('ABAIXO_DO_PLANO: label "Abaixo do plano" e tom warning', () => {
            const view = buildWorkoutAnalysisView({ ...completa, veredito: 'ABAIXO_DO_PLANO' });

            expect(view.verdict).toEqual({ label: 'Abaixo do plano', tone: 'warning' });
        });

        it('ACIMA_DO_PLANO: label "Acima do plano" e tom warning', () => {
            const view = buildWorkoutAnalysisView({ ...completa, veredito: 'ACIMA_DO_PLANO' });

            expect(view.verdict).toEqual({ label: 'Acima do plano', tone: 'warning' });
        });

        it('ESFORCO_ACIMA_DO_ESPERADO: label "Esforço acima do esperado" e tom warning', () => {
            const view = buildWorkoutAnalysisView({ ...completa, veredito: 'ESFORCO_ACIMA_DO_ESPERADO' });

            expect(view.verdict).toEqual({ label: 'Esforço acima do esperado', tone: 'warning' });
        });

        it('sem veredito no contrato: verdict é null, não undefined', () => {
            const view = buildWorkoutAnalysisView({ ...completa, veredito: undefined });

            expect(view.verdict).toBeNull();
        });
    });

    // fix-analysis-block-reason, 3.10
    it.each([
        [{ estado: 'AGUARDANDO_RELATO' as const }, 'aguardando_relato'],
        [{ estado: 'SEM_ANALISE' as const }, 'sem_analise'],
        [{ status: 'PENDING' as const }, 'pending'],
        [{ status: 'COMPLETED' as const }, 'done'],
    ])('%o vira %s', (campos, esperado) => {
        expect(buildWorkoutAnalysisView({ ...campos, executado: { rpe: 7 } }).status).toBe(esperado);
    });
});
