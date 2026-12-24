import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AnaliseWorkout } from '../../../types/AnaliseWorkout';
import { ExecucaoAnaliseBanner } from './ExecucaoAnaliseBanner';

const BASE: AnaliseWorkout = {
    id: 'a-1',
    treinoRealizadoId: 'tr-1',
    status: 'COMPLETED',
    summary: 'Saiu forte demais',
    recommendation: 'Segurar o início',
    primaryCause: 'PACING_ERROR',
    executionScore: 7,
};

const renderBanner = (data: AnaliseWorkout) =>
    render(<ExecucaoAnaliseBanner analise={{ status: 'pronta', data, refetch: vi.fn() }} />);

describe('ExecucaoAnaliseBanner', () => {
    it('mostra lado a lado a análise do treinador e o que foi enviado ao atleta', () => {
        renderBanner({
            ...BASE,
            atletaReconhecimento: 'Você segurou o ritmo.',
            atletaComoFoi: 'Saiu como planejado.',
            atletaEsforco: 'RPE 7 num treino previsto como 6.',
            atletaProximoTreino: 'Capriche no sono hoje.',
        });

        const treinador = screen.getByTestId('execucao-analise-treinador');
        expect(within(treinador).getByText('Para o treinador')).toBeInTheDocument();
        expect(within(treinador).getByText('Saiu forte demais')).toBeInTheDocument();

        const atleta = screen.getByTestId('execucao-analise-atleta');
        expect(within(atleta).getByText('Enviado ao atleta')).toBeInTheDocument();
        expect(within(atleta).getByText('Você segurou o ritmo.')).toBeInTheDocument();
        expect(within(atleta).getByText('Saiu como planejado.')).toBeInTheDocument();
        expect(within(atleta).getByText('RPE 7 num treino previsto como 6.')).toBeInTheDocument();
        expect(within(atleta).getByText('Capriche no sono hoje.')).toBeInTheDocument();
    });

    it('sem texto para o atleta (análise antiga ou bloqueada), avisa que nada foi enviado', () => {
        renderBanner(BASE);

        const atleta = screen.getByTestId('execucao-analise-atleta');
        expect(within(atleta).getByText('Nenhum retorno foi enviado ao atleta neste treino')).toBeInTheDocument();
    });

    // fix-analysis-block-reason, 3.3, 3.5 e 3.7: vocabulário de treinador e suporte (Q3)
    it('bloqueado pelo validador: texto de bloqueado com o motivo, sem a frase da retenção', () => {
        renderBanner({ ...BASE, atletaDesfecho: 'BLOQUEADO', atletaBloqueadoMotivo: 'NUMERO_INVENTADO' });

        const atleta = screen.getByTestId('execucao-analise-atleta');
        expect(within(atleta).getByText(/bloqueado/i)).toHaveTextContent('NUMERO_INVENTADO');
        expect(within(atleta).queryByText(/retida por sugerir mudança de plano/i)).toBeNull();
        expect(within(atleta).queryByText('Nenhum retorno foi enviado ao atleta neste treino')).toBeNull();
    });

    it('bloqueado pelo classificador: mostra a frase da mensagem retida', () => {
        renderBanner({ ...BASE, atletaDesfecho: 'BLOQUEADO', atletaBloqueadoMotivo: 'PRESCRICAO_CLASSIFICADOR', atletaMensagemRetida: true });

        expect(screen.getByText('Mensagem ao atleta retida por sugerir mudança de plano')).toBeInTheDocument();
    });

    it('vazio e falha têm textos distintos', () => {
        const { unmount } = renderBanner({ ...BASE, atletaDesfecho: 'VAZIO' });
        expect(screen.getByText('A IA não gerou retorno ao atleta neste treino (vazio)')).toBeInTheDocument();
        unmount();

        renderBanner({ ...BASE, atletaDesfecho: 'FALHA' });
        expect(screen.getByText('Falha ao gerar o retorno ao atleta neste treino')).toBeInTheDocument();
    });

    it('análise que falhou inteira: nota de falha, não some', () => {
        render(<ExecucaoAnaliseBanner analise={{ status: 'falhou', data: { ...BASE, status: 'FAILED', atletaDesfecho: 'FALHA' }, refetch: vi.fn() }} />);

        expect(screen.getByText('Análise da IA falhou neste treino')).toBeInTheDocument();
    });

    it('fora da janela: "Fora da janela de análise", nunca "indisponível"', () => {
        render(<ExecucaoAnaliseBanner analise={{ status: 'foraDaJanela', data: null, refetch: vi.fn() }} />);

        expect(screen.getByText('Fora da janela de análise')).toBeInTheDocument();
        expect(screen.queryByText(/indisponível/i)).toBeNull();
    });

    it('sem RPE segue "sem relato" como hoje', () => {
        render(<ExecucaoAnaliseBanner analise={{ status: 'semRpe', data: null, refetch: vi.fn() }} />);

        expect(screen.getByText('A análise da IA depende do RPE do atleta')).toBeInTheDocument();
    });
});
