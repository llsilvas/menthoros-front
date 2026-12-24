import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WeekAgendaRow } from './WeekAgendaRow';
import { workoutTypeColor } from '../../../theme/activeTheme';
import type { AgendaDay } from '../adapters/buildWeekAgenda';
import type { TreinoPlanejado } from '../../../types/TreinoPlanejado';

function diaConcluido(analiseDisponivel: boolean): AgendaDay {
    return {
        date: new Date(2026, 7, 25),
        iso: '2026-08-25',
        descansoPrescrito: false,
        emRevisao: false,
        isToday: false,
        status: 'concluido',
        workout: {
            title: 'Tempo',
            description: '',
            color: workoutTypeColor('CONTINUO'),
            durationMin: 61,
            distanceEstimated: false,
            temEtapas: true,
            treinoRealizadoId: 'tr1',
            analiseDisponivel,
            treino: { tipoTreino: 'CONTINUO', dataTreino: '2026-08-25', diaSemana: 'TERCA', distanciaKm: 0 },
        },
    };
}

function renderRow(d: AgendaDay) {
    return render(
        <WeekAgendaRow dia={d} expanded={false} onToggle={vi.fn()} onOpenDetail={vi.fn()} onRegister={vi.fn()} />,
    );
}

describe('WeekAgendaRow — sinal de análise', () => {
    it('mostra "Análise pronta" quando a flag vem do plano', () => {
        renderRow(diaConcluido(true));
        expect(screen.getByText('Análise pronta')).toBeInTheDocument();
    });

    it('concluído sem etapas ainda abre o detalhe — a análise mora lá', () => {
        const d = diaConcluido(true);
        d.workout!.temEtapas = false;
        renderRow(d);
        expect(screen.getByRole('button')).toHaveAttribute('aria-haspopup', 'dialog');
    });

    it('sem a flag, a linha fica como era', () => {
        renderRow(diaConcluido(false));
        expect(screen.queryByText('Análise pronta')).toBeNull();
    });
});

function diaProva(over: { distanceKm?: number; duracaoMinRaw?: string } = {}): AgendaDay {
    return {
        date: new Date(2026, 7, 25),
        iso: '2026-08-25',
        descansoPrescrito: false,
        emRevisao: false,
        isToday: false,
        status: 'pendente',
        workout: {
            title: 'Prova',
            description: 'Meia Maratona de São Paulo',
            color: workoutTypeColor('PROVA'),
            distanceKm: over.distanceKm ?? 21.1,
            distanceEstimated: false,
            temEtapas: false,
            analiseDisponivel: false,
            provaId: 'prova-1',
            duracaoMinRaw: over.duracaoMinRaw,
            treino: { tipoTreino: 'PROVA', dataTreino: '2026-08-25', diaSemana: 'TERCA', distanciaKm: over.distanceKm ?? 21.1 },
        },
    };
}

describe('WeekAgendaRow — dia da prova', () => {
    it('título é o nome da prova, não o rótulo genérico do tipo', () => {
        renderRow(diaProva());
        expect(screen.getByText('Meia Maratona de São Paulo')).toBeInTheDocument();
        expect(screen.queryByText('Prova', { selector: 'p' })).toBeNull();
    });

    it('meta mostra distância, "Prova" e a meta de tempo quando há duração', () => {
        renderRow(diaProva({ duracaoMinRaw: '01:45:00' }));
        expect(screen.getByText('21,1 km · Prova · meta 01:45:00')).toBeInTheDocument();
    });

    it('sem duração, a meta omite o trecho "meta hh:mm:ss"', () => {
        renderRow(diaProva({ duracaoMinRaw: undefined }));
        expect(screen.getByText('21,1 km · Prova')).toBeInTheDocument();
    });

    it('marca a linha com data-prova para o destaque visual (borda/fundo lime)', () => {
        renderRow(diaProva());
        expect(screen.getByTestId('week-agenda-row')).toHaveAttribute('data-prova', 'true');
    });

    it('um treino comum não ganha o marcador data-prova', () => {
        renderRow(diaConcluido(false));
        expect(screen.getByTestId('week-agenda-row')).not.toHaveAttribute('data-prova');
    });
});

describe('WeekAgendaRow — dia em ajuste com outro treino visível (D1-sel)', () => {
    it('mostra o selo de ajuste mesmo havendo outro treino no dia, sem esconder o treino', () => {
        const d = diaConcluido(false);
        d.emRevisao = true;
        renderRow(d);

        expect(screen.getByTestId('dia-em-ajuste')).toHaveTextContent('Outro treino deste dia está em ajuste');
        expect(screen.getByText('Tempo')).toBeInTheDocument();
        expect(screen.getByTestId('week-agenda-row')).toHaveAttribute('data-in-review', 'true');
    });

    it('o selo entra no nome acessível do botão da linha', () => {
        const d = diaConcluido(false);
        d.emRevisao = true;
        renderRow(d);

        expect(screen.getByRole('button').getAttribute('aria-label')).toMatch(/em ajuste$/);
    });

    it('sem revisão não há selo', () => {
        renderRow(diaConcluido(false));

        expect(screen.queryByTestId('dia-em-ajuste')).toBeNull();
    });
});


function diaPerdido(parcial: Partial<TreinoPlanejado>, status: AgendaDay['status']): AgendaDay {
    return {
        date: new Date(2026, 11, 18),
        iso: '2026-12-18',
        descansoPrescrito: false,
        emRevisao: false,
        isToday: false,
        status,
        workout: {
            title: 'Contínuo',
            description: '',
            color: workoutTypeColor('CONTINUO'),
            distanceEstimated: false,
            temEtapas: false,
            analiseDisponivel: false,
            treino: { tipoTreino: 'CONTINUO', dataTreino: '2026-12-18', diaSemana: 'SEXTA', distanciaKm: 8, statusTreino: 'PERDIDO', ...parcial },
        },
    };
}

describe('WeekAgendaRow — pulado e sem registro (3.4, A7)', () => {
    it('declarado com motivo: "pulado · dor"', () => {
        renderRow(diaPerdido({ puladoEm: '2026-12-18T07:00:00', motivoPulo: 'DOR' }, 'pulado'));
        expect(screen.getByText('pulado · dor')).toBeInTheDocument();
    });

    it('declarado sem motivo: "pulado"', () => {
        renderRow(diaPerdido({ puladoEm: '2026-12-18T07:00:00' }, 'pulado'));
        expect(screen.getByText('pulado')).toBeInTheDocument();
    });

    it('sem declaração: "sem registro", nunca "pulado"', () => {
        renderRow(diaPerdido({}, 'sem_registro'));
        expect(screen.getByText('sem registro')).toBeInTheDocument();
        expect(screen.queryByText(/pulado/)).toBeNull();
    });
});
