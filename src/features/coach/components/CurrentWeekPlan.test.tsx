import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CurrentWeekPlan } from './CurrentWeekPlan';
import type { PlanoVigenteDto, TreinoPlanejadoResumoDto } from '../../../types/AtletaPerfilCoach';
import * as useTreinoHook from '../../../hooks/useTreinoPlanejado';

vi.mock('../../../hooks/useTreinoPlanejado');

const TREINO_SEGUNDA: TreinoPlanejadoResumoDto = {
    id: 'treino-1',
    diaSemana: 'SEGUNDA',
    tipoTreino: 'FACIL',
    distanciaKm: 10,
    statusExecucao: 'PENDENTE',
    duracaoMin: 'PT60M',
    zonaAlvo: 'Z2',
    percepcaoEsforcoEsperada: 5,
    tssPlanejado: 65,
};

const TREINO_QUARTA: TreinoPlanejadoResumoDto = {
    id: 'treino-2',
    diaSemana: 'QUARTA',
    tipoTreino: 'TEMPO',
    distanciaKm: 12,
    statusExecucao: 'PENDENTE',
    duracaoMin: 'PT1H30M',
    zonaAlvo: 'Z4',
    percepcaoEsforcoEsperada: 7,
};

const PLANO_APROVADO: PlanoVigenteDto = {
    planoId: 'plano-1',
    semanaInicio: '2026-06-23',
    semanaFim: '2026-06-29',
    reviewStatus: 'APROVADO',
    treinos: [TREINO_SEGUNDA, TREINO_QUARTA],
};

const PLANO_AGUARDANDO: PlanoVigenteDto = {
    ...PLANO_APROVADO,
    reviewStatus: 'AGUARDANDO_REVISAO',
};

const mockEditarTreino = vi.fn();

function stubEditHook(isSaving = false) {
    vi.mocked(useTreinoHook.useTreinoPlanejado).mockReturnValue({
        isSaving,
        isDeleting: false,
        saveError: null,
        deleteError: null,
        editarTreino: mockEditarTreino,
        adicionarTreino: vi.fn(),
        excluirTreino: vi.fn(),
    });
}

describe('CurrentWeekPlan', () => {
    const onGerarPlano = vi.fn();
    const onRevisarPlano = vi.fn();
    const onTreinoEditado = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        stubEditHook();
    });

    it('exibe botão Gerar Plano quando plano é null', () => {
        render(
            <CurrentWeekPlan
                plano={null}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );
        expect(screen.getByRole('button', { name: /gerar plano/i })).toBeInTheDocument();
    });

    it('exibe cards de treino com tipo, distância e duração quando plano APROVADO', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_APROVADO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        // Rótulo humano do tipo (não o enum cru) e a distância como veio do backend.
        expect(screen.getByText('Fácil')).toBeInTheDocument();
        expect(screen.queryByText('FACIL')).not.toBeInTheDocument();
        expect(screen.getByText('10 km')).toBeInTheDocument();
        expect(screen.getByText(/60 min/)).toBeInTheDocument();
    });

    it('exibe zona alvo, RPE e TSS planejado nos cards', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_APROVADO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        expect(screen.getByText(/Z2/)).toBeInTheDocument();
        expect(screen.getByText('5/10')).toBeInTheDocument();
        expect(screen.getByText('TSS')).toBeInTheDocument();
        expect(screen.getByText('65')).toBeInTheDocument();
    });

    it('não exibe TSS quando tssPlanejado é null/ausente', () => {
        const planoSemTss = {
            ...PLANO_APROVADO,
            treinos: [{ ...TREINO_SEGUNDA, tssPlanejado: null }],
        };
        render(
            <CurrentWeekPlan
                plano={planoSemTss}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        expect(screen.queryByText('TSS')).not.toBeInTheDocument();
    });

    it('converte corretamente PT1H30M para 90 min', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_APROVADO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        expect(screen.getByText(/90 min/)).toBeInTheDocument();
    });

    it('converte formato legado HH:MM:SS para minutos', () => {
        const planoLegado = {
            ...PLANO_APROVADO,
            treinos: [{ ...TREINO_SEGUNDA, duracaoMin: '01:30:00' }],
        };
        render(
            <CurrentWeekPlan
                plano={planoLegado}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        expect(screen.getByText(/90 min/)).toBeInTheDocument();
    });

    it('NÃO exibe botão editar quando plano APROVADO', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_APROVADO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
            />,
        );

        expect(screen.queryByRole('button', { name: /editar treino/i })).not.toBeInTheDocument();
    });

    it('exibe banner + treinos + botões editar quando AGUARDANDO_REVISAO', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_AGUARDANDO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
                onTreinoEditado={onTreinoEditado}
            />,
        );

        expect(screen.getByText(/aguardando revisão/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /revisar/i })).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /editar treino/i }).length).toBeGreaterThanOrEqual(1);
    });

    it('clicar editar abre dialog com campos do treino', () => {
        render(
            <CurrentWeekPlan
                plano={PLANO_AGUARDANDO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
                onTreinoEditado={onTreinoEditado}
            />,
        );

        fireEvent.click(screen.getAllByRole('button', { name: /editar treino/i })[0]);

        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByDisplayValue('10')).toBeInTheDocument();
    });

    it('o editor abre com a data derivada do dia e salvar outro campo não manda dataTreino (2.4)', async () => {
        mockEditarTreino.mockResolvedValue({ id: 'treino-1' });

        render(
            <CurrentWeekPlan
                plano={PLANO_AGUARDANDO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
                onTreinoEditado={onTreinoEditado}
            />,
        );

        fireEvent.click(screen.getAllByRole('button', { name: /editar treino/i })[0]);
        // Resumo sem dataTreino: segunda da semana que começa em 2026-06-23.
        expect(screen.getByLabelText('Dia do treino')).toHaveValue('2026-06-23');

        fireEvent.change(screen.getByDisplayValue('10'), { target: { value: '15' } });
        fireEvent.click(screen.getByRole('button', { name: /salvar/i }));

        await waitFor(() => expect(mockEditarTreino).toHaveBeenCalledTimes(1));
        expect(mockEditarTreino.mock.calls[0][2]).not.toHaveProperty('dataTreino');
    });

    it('salvar chama editarTreino e onTreinoEditado', async () => {
        mockEditarTreino.mockResolvedValue({ id: 'treino-1' });

        render(
            <CurrentWeekPlan
                plano={PLANO_AGUARDANDO}
                onGerarPlano={onGerarPlano}
                onRevisarPlano={onRevisarPlano}
                onTreinoEditado={onTreinoEditado}
            />,
        );

        fireEvent.click(screen.getAllByRole('button', { name: /editar treino/i })[0]);

        const distInput = screen.getByDisplayValue('10');
        fireEvent.change(distInput, { target: { value: '15' } });

        fireEvent.click(screen.getByRole('button', { name: /salvar/i }));

        await waitFor(() => {
            expect(mockEditarTreino).toHaveBeenCalledWith(
                'plano-1',
                'treino-1',
                expect.objectContaining({ distanciaKm: 15 }),
            );
            expect(onTreinoEditado).toHaveBeenCalled();
        });
    });
});

describe('CurrentWeekPlan — parcial', () => {
    it('card do perfil mostra o estado e o cadeado do parcial', () => {
        stubEditHook();
        render(
            <CurrentWeekPlan
                plano={{ ...PLANO_APROVADO, treinos: [{ ...TREINO_SEGUNDA, statusExecucao: 'PARCIAL', editable: false, editRejection: 'NOT_PENDING' }] }}
                atletaId="atleta-1"
                onGerarPlano={vi.fn()}
                onRevisarPlano={vi.fn()}
                onTreinoEditado={vi.fn()}
            />,
        );

        expect(screen.getByText('Feito em parte')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Treino feito em parte — não editável' })).toBeInTheDocument();
    });
});
