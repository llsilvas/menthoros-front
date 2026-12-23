import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkoutReportStep } from './WorkoutReportStep';

function renderStep(props: Partial<React.ComponentProps<typeof WorkoutReportStep>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onSkip = vi.fn();
  render(<WorkoutReportStep onSubmit={onSubmit} onSkip={onSkip} {...props} />);
  return { onSubmit, onSkip };
}

const escala = (nome: RegExp) => screen.getByRole('radiogroup', { name: nome });

describe('WorkoutReportStep', () => {
  it('cinco escalas de 1 a 10: RPE, dor, fadiga, sono e recuperação', () => {
    renderStep();
    for (const nome of [/percepção de esforço/i, /dor/i, /fadiga/i, /sono/i, /recuperação/i]) {
      expect(within(escala(nome)).getAllByRole('radio')).toHaveLength(10);
    }
  });

  it('envio exige o RPE; os quatro sinais são opcionais e só vão quando escolhidos', async () => {
    const { onSubmit } = renderStep();
    const enviar = screen.getByRole('button', { name: /^enviar$/i });
    expect(enviar).toBeDisabled();

    await userEvent.click(within(escala(/percepção de esforço/i)).getByRole('radio', { name: '7' }));
    await userEvent.click(within(escala(/fadiga/i)).getByRole('radio', { name: '4' }));
    await userEvent.click(enviar);

    expect(onSubmit).toHaveBeenCalledWith({ percepcaoEsforco: 7, nivelFadiga: 4 });
  });

  it('os cinco sinais vão no envio quando todos escolhidos', async () => {
    const { onSubmit } = renderStep();
    await userEvent.click(within(escala(/percepção de esforço/i)).getByRole('radio', { name: '6' }));
    await userEvent.click(within(escala(/dor/i)).getByRole('radio', { name: '2' }));
    await userEvent.click(within(escala(/fadiga/i)).getByRole('radio', { name: '5' }));
    await userEvent.click(within(escala(/sono/i)).getByRole('radio', { name: '8' }));
    await userEvent.click(within(escala(/recuperação/i)).getByRole('radio', { name: '7' }));
    await userEvent.click(screen.getByRole('button', { name: /^enviar$/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      percepcaoEsforco: 6, nivelDor: 2, nivelFadiga: 5, qualidadeSonoNoiteAnterior: 8, nivelRecuperacao: 7,
    });
  });

  it('tocar de novo num sinal opcional desmarca', async () => {
    const { onSubmit } = renderStep();
    await userEvent.click(within(escala(/percepção de esforço/i)).getByRole('radio', { name: '6' }));
    const dor3 = within(escala(/dor/i)).getByRole('radio', { name: '3' });
    await userEvent.click(dor3);
    await userEvent.click(dor3);
    expect(dor3).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(screen.getByRole('button', { name: /^enviar$/i }));
    expect(onSubmit).toHaveBeenCalledWith({ percepcaoEsforco: 6 });
  });

  it('"Pular" não envia nada', async () => {
    const { onSubmit, onSkip } = renderStep();
    await userEvent.click(screen.getByRole('button', { name: /pular/i }));
    expect(onSkip).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('mostra o erro e trava o envio enquanto envia', () => {
    renderStep({ error: 'Não foi possível salvar. Tente novamente.', submitting: true });
    expect(screen.getByText(/não foi possível salvar/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /enviando/i })).toBeDisabled();
  });
});
