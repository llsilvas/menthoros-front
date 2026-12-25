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

  it('tocar de novo num nível já escolhido mantém a escolha (semântica de radio)', async () => {
    renderStep();
    const dor3 = within(escala(/dor/i)).getByRole('radio', { name: '3' });
    await userEvent.click(dor3);
    await userEvent.click(dor3);
    expect(dor3).toHaveAttribute('aria-checked', 'true');
  });

  it('"Limpar" desfaz a escolha de um sinal opcional; o RPE não tem "Limpar"', async () => {
    const { onSubmit } = renderStep();
    expect(screen.queryByRole('button', { name: /limpar/i })).toBeNull();
    await userEvent.click(within(escala(/percepção de esforço/i)).getByRole('radio', { name: '6' }));
    expect(screen.queryByRole('button', { name: /limpar percepção/i })).toBeNull();

    await userEvent.click(within(escala(/dor/i)).getByRole('radio', { name: '3' }));
    await userEvent.click(screen.getByRole('button', { name: 'Limpar Dor' }));

    expect(within(escala(/dor/i)).getByRole('radio', { name: '3' })).toHaveAttribute('aria-checked', 'false');
    expect(within(escala(/dor/i)).getByRole('radio', { name: '1' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: /^enviar$/i }));
    expect(onSubmit).toHaveBeenCalledWith({ percepcaoEsforco: 6 });
  });

  it('teclado: um único item tabulável por escala; setas movem e selecionam; Home/End', async () => {
    renderStep();
    const radios = within(escala(/percepção de esforço/i)).getAllByRole('radio');
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
    expect(radios[0]).toHaveAttribute('tabindex', '0');

    await userEvent.tab();
    expect(radios[0]).toHaveFocus();
    await userEvent.tab();
    expect(within(escala(/dor/i)).getAllByRole('radio')[0]).toHaveFocus();
    await userEvent.tab({ shift: true });

    await userEvent.keyboard('{ArrowRight}');
    expect(radios[1]).toHaveFocus();
    expect(radios[1]).toHaveAttribute('aria-checked', 'true');
    expect(radios.filter((r) => r.tabIndex === 0)).toEqual([radios[1]]);

    await userEvent.keyboard('{ArrowDown}');
    expect(radios[2]).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
    expect(radios[0]).toHaveFocus();
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');

    await userEvent.keyboard('{ArrowLeft}');
    expect(radios[9]).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{Home}');
    expect(radios[0]).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(radios[9]).toHaveFocus();
    expect(radios[9]).toHaveAttribute('aria-checked', 'true');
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
