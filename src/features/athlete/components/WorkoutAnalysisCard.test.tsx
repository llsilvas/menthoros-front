import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { WorkoutAnalysisCard } from './WorkoutAnalysisCard';
import type { WorkoutAnalysisView } from '../adapters/buildWorkoutAnalysisView';

const done: WorkoutAnalysisView = {
    status: 'done',
    reconhecimento: 'Você segurou o ritmo nos dois blocos.',
    comoFoi: 'Saiu como planejado.',
    esforco: 'Pesou um pouco mais que o esperado.',
    proximoTreino: 'Capriche no sono hoje.',
    rpeChipLabel: 'RPE 7/10 · Difícil',
    metrics: [
        { key: 'duracao', text: '58 min' },
        { key: 'distancia', text: '11,2 km' },
        { key: 'rpe', text: '7/10', color: '#FBBF24' },
    ],
    planLine: 'plano 61 min · 11,0 km · RPE esperado 6/10',
    verdict: null,
};

describe('WorkoutAnalysisCard', () => {
    it('mostra a atribuição do Garmin no card completo; embutido (Home) não repete (CA8)', () => {
        const { rerender } = render(<WorkoutAnalysisCard view={{ ...done, attribution: 'Garmin Forerunner 970' }} />);
        expect(screen.getByText('Garmin Forerunner 970')).toBeInTheDocument();

        rerender(<WorkoutAnalysisCard view={{ ...done, attribution: 'Garmin Forerunner 970' }} embedded />);
        expect(screen.queryByText('Garmin Forerunner 970')).toBeNull();
    });

    it.each([['done', done], ['pending', { ...done, status: 'pending' as const }]])(
        'prescrição em revisão (%s): avisa que a comparação volta com a aprovação e não mostra plano nem veredito (N7l)',
        (_nome, base) => {
            render(<WorkoutAnalysisCard view={{ ...base, planLine: undefined, prescricaoEmRevisao: true }} />);

            expect(screen.getByTestId('prescricao-em-revisao')).toHaveTextContent(
                'Seu coach está ajustando este treino. A comparação com o plano volta quando ele aprovar.',
            );
            expect(screen.queryByText(/plano 61 min/)).not.toBeInTheDocument();
        },
    );

    it('sem revisão o aviso não aparece', () => {
        render(<WorkoutAnalysisCard view={done} />);

        expect(screen.queryByTestId('prescricao-em-revisao')).not.toBeInTheDocument();
    });

    it('done, fechado: métricas em uma linha, linha de plano e só o reconhecimento (resumo) visíveis', () => {
        render(<WorkoutAnalysisCard view={done} />);

        expect(screen.getByText('Análise do treino')).toBeInTheDocument();
        // Texto quebrado em spans (RPE com cor própria) — match pelo textContent agregado.
        expect(
            screen.getByText((_, el) => el?.textContent === '58 min · 11,2 km · 7/10' && el.tagName === 'P'),
        ).toBeInTheDocument();
        expect(screen.getByText('plano 61 min · 11,0 km · RPE esperado 6/10')).toBeInTheDocument();
        expect(screen.getByText('Você segurou o ritmo nos dois blocos.')).toBeInTheDocument();
        expect(screen.queryByText('Saiu como planejado.')).not.toBeInTheDocument();
        expect(screen.queryByText('Capriche no sono hoje.')).not.toBeInTheDocument();
        expect(screen.queryByText('Pesou um pouco mais que o esperado.')).not.toBeInTheDocument();
        expect(screen.getByText(/Não substitui o feedback do seu treinador/)).toBeInTheDocument();
    });

    it('done: resumo fica dentro do contêiner ai-highlight', () => {
        render(<WorkoutAnalysisCard view={done} />);

        const highlight = screen.getByTestId('ai-highlight');
        expect(highlight).toContainElement(screen.getByText('Você segurou o ritmo nos dois blocos.'));
    });

    it('embedded: sem o card/cabeçalho externo (data-testid card-header) — o rótulo "Análise do treino" migra para dentro do ai-highlight', () => {
        render(<WorkoutAnalysisCard view={done} embedded />);

        expect(screen.queryByTestId('card-header')).not.toBeInTheDocument();
        const highlight = screen.getByTestId('ai-highlight');
        expect(highlight).toContainElement(screen.getByText('Análise do treino'));
        expect(screen.getByText('Você segurou o ritmo nos dois blocos.')).toBeInTheDocument();
    });

    it('não-embedded (default): mantém o card/cabeçalho externo "Análise do treino", sem repeti-lo dentro do ai-highlight', () => {
        render(<WorkoutAnalysisCard view={done} />);

        expect(screen.getByTestId('card-header')).toBeInTheDocument();
        expect(screen.getAllByText('Análise do treino')).toHaveLength(1);
    });

    it('done: "Ver análise completa" revela comoFoi, proximoTreino e esforco (ocultos até o toque)', async () => {
        const user = userEvent.setup();
        render(<WorkoutAnalysisCard view={done} />);

        const toggle = screen.getByRole('button', { name: /ver análise completa/i });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Saiu como planejado.')).not.toBeInTheDocument();
        expect(screen.queryByText('Capriche no sono hoje.')).not.toBeInTheDocument();
        expect(screen.queryByText('Pesou um pouco mais que o esperado.')).not.toBeInTheDocument();

        await user.click(toggle);

        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Saiu como planejado.')).toBeInTheDocument();
        expect(screen.getByText('Capriche no sono hoje.')).toBeInTheDocument();
        expect(screen.getByText('Pesou um pouco mais que o esperado.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /ver menos/i })).toBeInTheDocument();
    });

    it('sem plano diferente: linha de plano não é renderizada', () => {
        render(<WorkoutAnalysisCard view={{ ...done, planLine: undefined }} />);

        expect(screen.queryByText(/^plano /)).not.toBeInTheDocument();
    });

    it('pending: frase + skeleton, sem caixa aninhada, com as métricas', () => {
        render(
            <WorkoutAnalysisCard
                view={{ status: 'pending', metrics: [{ key: 'duracao', text: '58 min' }], verdict: null }}
            />,
        );

        expect(screen.getByText(/Analisando o seu treino/)).toBeInTheDocument();
        expect(screen.getByText('58 min')).toBeInTheDocument();
        expect(screen.queryByTestId('ai-highlight')).not.toBeInTheDocument();
        expect(screen.queryByText(/Não substitui o feedback do seu treinador/)).not.toBeInTheDocument();
    });

    it('done sem reconhecimento: o botão continua oferecendo os demais textos ao expandir', async () => {
        const user = userEvent.setup();
        render(<WorkoutAnalysisCard view={{ ...done, reconhecimento: undefined }} />);

        expect(screen.queryByText(/Você segurou o ritmo/)).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /ver análise completa/i }));
        expect(screen.getByText('Saiu como planejado.')).toBeInTheDocument();
    });

    it('com veredito, mostra o chip no cabeçalho quando não embutido', () => {
        render(<WorkoutAnalysisCard view={{ ...done, verdict: { label: 'Dentro do plano', tone: 'success' } }} />);

        expect(screen.getByTestId('workout-verdict-chip')).toHaveTextContent('Dentro do plano');
    });

    it('embutido na Home, não duplica o chip (a Home já mostra na linha de "Treino feito")', () => {
        render(
            <WorkoutAnalysisCard
                view={{ ...done, verdict: { label: 'Dentro do plano', tone: 'success' } }}
                embedded
            />,
        );

        expect(screen.queryByTestId('workout-verdict-chip')).toBeNull();
    });

    // fix-analysis-block-reason, 3.2: texto público da Q3, sem motivo interno nem promessa de aviso
    it.each([
        ['aguardando_relato', /aguardando seu relato/i],
        ['pending', /analisando o seu treino/i],
        ['sem_analise', /sem análise/i],
    ] as const)('estado %s mostra o texto público', (status, texto) => {
        render(<WorkoutAnalysisCard view={{ status, metrics: [], verdict: null }} />);

        expect(screen.getByText(texto)).toBeInTheDocument();
        const card = screen.getByTestId('workout-analysis-card');
        expect(card.textContent).not.toMatch(/bloquead|falha|treinador foi avisado|coach foi avisado|PRESCRICAO_CLASSIFICADOR/i);
        expect(screen.queryByText(/Analisando/)).toBe(status === 'pending' ? screen.getByText(/Analisando/) : null);
    });
});
