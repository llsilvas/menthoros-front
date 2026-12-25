import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PartialWorkoutPanel } from './PartialWorkoutPanel';

function renderPanel(props: Partial<React.ComponentProps<typeof PartialWorkoutPanel>> = {}) {
  const onDeclare = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(<PartialWorkoutPanel totalEtapas={4} onDeclare={onDeclare} onCancel={onCancel} {...props} />);
  return { onDeclare, onCancel };
}

describe('PartialWorkoutPanel', () => {
  it('com etapas: uma opção por contagem possível (1 a N−1); um toque declara (A3)', async () => {
    const { onDeclare } = renderPanel();
    expect(screen.getByText(/quantas etapas você concluiu/i)).toBeInTheDocument();
    const opcoes = screen.getAllByRole('button', { name: /de 4$/ });
    expect(opcoes.map((b) => b.textContent)).toEqual(['1 de 4', '2 de 4', '3 de 4']);

    await userEvent.click(screen.getByRole('button', { name: '2 de 4' }));
    expect(onDeclare).toHaveBeenCalledWith({ etapasConcluidas: 2 });
  });

  it('sem etapas e com duração: minutos feitos, menores que o prescrito', async () => {
    const { onDeclare } = renderPanel({ totalEtapas: 0, duracaoMin: 60 });
    const campo = screen.getByRole('spinbutton', { name: /minutos feitos/i });
    const salvar = screen.getByRole('button', { name: /salvar/i });
    expect(salvar).toBeDisabled();

    await userEvent.type(campo, '60');
    expect(salvar).toBeDisabled();
    await userEvent.clear(campo);
    await userEvent.type(campo, '30');
    await userEvent.click(salvar);

    expect(onDeclare).toHaveBeenCalledWith({ duracaoFeitaMin: 30 });
  });

  it('"Cancelar" fecha sem declarar', async () => {
    const { onDeclare, onCancel } = renderPanel();
    await userEvent.click(screen.getByRole('button', { name: /cancelar/i }));
    expect(onCancel).toHaveBeenCalled();
    expect(onDeclare).not.toHaveBeenCalled();
  });

  it('mostra o erro do backend e trava as opções enquanto envia', () => {
    renderPanel({ error: 'Fração fora de (0, 1)', submitting: true });
    expect(screen.getByText('Fração fora de (0, 1)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2 de 4' })).toBeDisabled();
  });
});
