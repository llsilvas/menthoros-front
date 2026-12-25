import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHashRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkoutDetailDrawer } from './WorkoutDetailDrawer';
import { useAthleteWorkoutAnalysis } from '../hooks/useAthleteWorkoutAnalysis';
import { workoutTypeColor } from '../../../theme/activeTheme';
import type { AgendaDay } from '../adapters/buildWeekAgenda';
import { AthleteFeedbackService } from '../../../api/services/AthleteFeedbackService';
import type { AthleteWorkoutAnalysis } from '../../../types/AthleteWorkoutAnalysis';

vi.mock('../hooks/useAthleteWorkoutAnalysis', () => ({
    useAthleteWorkoutAnalysis: vi.fn(),
}));
vi.mock('../../../api/services/AthleteFeedbackService', () => ({
    AthleteFeedbackService: { registrarFeedback: vi.fn() },
}));

const useAnalysis = vi.mocked(useAthleteWorkoutAnalysis);

const completa: AthleteWorkoutAnalysis = {
    status: 'COMPLETED',
    reconhecimento: 'Você segurou o ritmo nos dois blocos.',
    comoFoi: 'Saiu como planejado.',
    esforco: 'Pesou um pouco mais que o esperado.',
    proximoTreino: 'Capriche no sono hoje.',
    executado: { duracaoMin: 58, rpe: 7 },
};

function dia(over: Partial<AgendaDay> = {}): AgendaDay {
    return {
        date: new Date(2026, 7, 25),
        iso: '2026-08-25',
        isToday: false,
        status: 'concluido',
        descansoPrescrito: false,
        emRevisao: false,
        workout: {
            title: 'Tempo',
            description: 'Dois blocos de tempo.',
            color: workoutTypeColor('CONTINUO'),
            durationMin: 61,
            distanceEstimated: false,
            temEtapas: true,
            treinoRealizadoId: 'tr1',
            analiseDisponivel: true,
            treino: {
                tipoTreino: 'CONTINUO',
                dataTreino: '2026-08-25',
                diaSemana: 'TERCA',
                distanciaKm: 0,
                percepcaoEsforcoRealizado: 7,
                etapas: [{ tipoEtapa: 'AQUECIMENTO', duracaoMin: 15 }],
            },
        },
        ...over,
    };
}

function renderDrawer(d: AgendaDay) {
    const router = createHashRouter([
        { path: '/', element: <WorkoutDetailDrawer dia={d} onClose={vi.fn()} onRegister={vi.fn()} /> },
    ]);
    return render(<RouterProvider router={router} />);
}

describe('WorkoutDetailDrawer — análise do treino', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('concluído com análise pronta: chip com RPE e card com os blocos', () => {
        useAnalysis.mockReturnValue({ analysis: completa, status: 'done', error: null, loading: false, recarregar: vi.fn() });

        renderDrawer(dia());

        expect(useAnalysis).toHaveBeenCalledWith('tr1');
        expect(screen.getByText('Concluído')).toBeInTheDocument();
        expect(screen.getByText('RPE 7/10 · Difícil')).toBeInTheDocument();
        expect(screen.getByTestId('workout-analysis-card')).toBeInTheDocument();
        expect(screen.getByText('Você segurou o ritmo nos dois blocos.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /registrar treino/i })).toBeNull();
    });

    it('concluído sem análise (204): chip sem card — o drawer segue útil', () => {
        useAnalysis.mockReturnValue({ analysis: null, status: 'empty', error: null, loading: false, recarregar: vi.fn() });

        renderDrawer(dia());

        expect(screen.getByText('Concluído')).toBeInTheDocument();
        expect(screen.queryByTestId('workout-analysis-card')).toBeNull();
        expect(screen.getByText('Dois blocos de tempo.')).toBeInTheDocument();
    });

    it('dia de hoje pendente: sem chip, sem card, com "Registrar treino" — hook desligado', () => {
        useAnalysis.mockReturnValue({ analysis: null, status: 'idle', error: null, loading: false, recarregar: vi.fn() });

        renderDrawer(dia({ isToday: true, status: 'pendente' }));

        expect(useAnalysis).toHaveBeenCalledWith(null);
        expect(screen.queryByText('Concluído')).toBeNull();
        expect(screen.queryByTestId('workout-analysis-card')).toBeNull();
        expect(screen.getByRole('button', { name: /registrar treino/i })).toBeInTheDocument();
    });

    it('concluído: "Compartilhar" leva à tela de compartilhar do realizado; pendente não mostra', () => {
        useAnalysis.mockReturnValue({ analysis: null, status: 'empty', error: null, loading: false, recarregar: vi.fn() });

        const { unmount } = renderDrawer(dia());
        expect(screen.getByRole('link', { name: 'Compartilhar' })).toHaveAttribute('href', '#/athlete/share/tr1');
        unmount();

        renderDrawer(dia({ isToday: true, status: 'pendente' }));
        expect(screen.queryByRole('link', { name: 'Compartilhar' })).toBeNull();
    });

    // fix-analysis-block-reason, 3.1, 3.4, 3.6
    it.each([
        ['aguardando_relato', 'AGUARDANDO_RELATO', /aguardando seu relato/i],
        ['sem_analise', 'SEM_ANALISE', /sem análise/i],
    ] as const)('estado %s: o card aparece com o texto público', (status, estado, texto) => {
        useAnalysis.mockReturnValue({ analysis: { estado, executado: {} }, status, error: null, loading: false, recarregar: vi.fn() });

        renderDrawer(dia());

        expect(screen.getByTestId('workout-analysis-card')).toBeInTheDocument();
        expect(screen.getByText(texto)).toBeInTheDocument();
    });

    it('aguardando relato abre o "Como foi?"; o envio usa o id do realizado e reconsulta a análise', async () => {
        const recarregar = vi.fn();
        vi.mocked(AthleteFeedbackService.registrarFeedback).mockResolvedValue({} as never);
        useAnalysis.mockReturnValue({
            analysis: { estado: 'AGUARDANDO_RELATO', executado: {} }, status: 'aguardando_relato', error: null, loading: false, recarregar,
        });

        renderDrawer(dia({ workout: { ...dia().workout!, treino: { ...dia().workout!.treino, percepcaoEsforcoRealizado: undefined } } }));

        expect(screen.getByText('Como foi?')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('radio', { name: /^6\b/ }));
        await userEvent.click(screen.getByRole('button', { name: /enviar|salvar/i }));

        await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1));
        expect(AthleteFeedbackService.registrarFeedback).toHaveBeenCalledWith('tr1', expect.objectContaining({ percepcaoEsforco: 6 }));
    });

    it.each(['done', 'pending', 'sem_analise', 'empty'] as const)('estado %s não mostra o "Como foi?"', (status) => {
        useAnalysis.mockReturnValue({
            analysis: status === 'empty' ? null : { ...completa, status: status === 'done' ? 'COMPLETED' : 'PENDING' },
            status, error: null, loading: false, recarregar: vi.fn(),
        });

        renderDrawer(dia());

        expect(screen.queryByText('Como foi?')).toBeNull();
    });
});
