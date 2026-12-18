import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InjuryActiveBlock } from './InjuryActiveBlock';
import { InjuryClearanceService } from '../../../api/services/InjuryClearanceService';

vi.mock('../../../api/services/InjuryClearanceService');

describe('InjuryActiveBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(InjuryClearanceService.pedirLiberacao).mockResolvedValue(undefined);
  });

  it.each([
    ['Estou sem dor — avisar meu treinador', 'SEM_DOR'],
    ['Fui liberado pelo médico', 'LIBERADO_MEDICO'],
  ])('"%s" pede a liberação com o sinal %s e confirma', async (rotulo, tipo) => {
    render(<InjuryActiveBlock descricao="dor no joelho" onAvisarDor={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: rotulo }));

    expect(InjuryClearanceService.pedirLiberacao).toHaveBeenCalledWith(tipo);
    expect(await screen.findByText(/avisamos seu treinador/i)).toBeInTheDocument();
  });

  it('pedido já pendente (409) vira aviso, não erro', async () => {
    vi.mocked(InjuryClearanceService.pedirLiberacao).mockRejectedValue(
      Object.assign(new Error('Conflito'), { status: 409, body: { code: 'PEDIDO_JA_PENDENTE' } }),
    );
    render(<InjuryActiveBlock onAvisarDor={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /estou sem dor/i }));

    expect(await screen.findByText(/você já avisou seu treinador/i)).toBeInTheDocument();
    expect(screen.queryByText(/não foi possível avisar/i)).toBeNull();
  });

  it('outra falha mostra o erro e deixa tentar de novo', async () => {
    vi.mocked(InjuryClearanceService.pedirLiberacao).mockRejectedValue(new Error('500'));
    render(<InjuryActiveBlock onAvisarDor={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /estou sem dor/i }));

    expect(await screen.findByText(/não foi possível avisar seu treinador/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /estou sem dor/i })).toBeEnabled();
  });

  it('o botão vermelho chama o reporte de dor', async () => {
    const onAvisarDor = vi.fn();
    render(<InjuryActiveBlock onAvisarDor={onAvisarDor} />);
    await userEvent.click(screen.getByRole('button', { name: /senti dor ou lesão nova/i }));
    expect(onAvisarDor).toHaveBeenCalledTimes(1);
  });
});
