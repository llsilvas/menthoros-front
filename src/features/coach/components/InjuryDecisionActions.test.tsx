import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InjuryDecisionActions } from './InjuryDecisionActions';
import { InjuryClearanceService } from '../../../api/services/InjuryClearanceService';
import { ApiError } from '../../../api/core/ApiError';

vi.mock('../../../api/services/InjuryClearanceService');

const erro409 = (code: string) =>
  new ApiError({ method: 'POST', url: '' }, { url: '', ok: false, status: 409, statusText: '', body: { code } }, 'conflito');

describe('InjuryDecisionActions', () => {
  const onDecidido = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(InjuryClearanceService.darCiencia).mockResolvedValue(undefined as never);
    vi.mocked(InjuryClearanceService.manterRestricao).mockResolvedValue(undefined as never);
    vi.mocked(InjuryClearanceService.liberar).mockResolvedValue(undefined as never);
  });

  it('não renderiza nada sem motivo de lesão', () => {
    const { container } = render(<InjuryDecisionActions atletaId="a1" motivos={['INATIVIDADE']} onDecidido={onDecidido} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('diz o efeito de cada decisão antes do clique', () => {
    render(<InjuryDecisionActions atletaId="a1" motivos={['INATIVIDADE', 'LESAO_REPORTADA', 'LIBERACAO_SOLICITADA']} onDecidido={onDecidido} />);

    expect(screen.getByText(/a semana atual não foi alterada.*a lesão continua ativa/i)).toBeInTheDocument();
    expect(screen.getByText(/segue em modo seguro até você decidir.*saem do modo seguro/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/observação/i)).toHaveAccessibleDescription(/vale para os dois caminhos/i);
  });

  it('Ciente chama a ciência e avisa o Inbox (CA44)', async () => {
    render(<InjuryDecisionActions atletaId="a1" motivos={['INATIVIDADE', 'LESAO_REPORTADA']} onDecidido={onDecidido} />);

    await userEvent.click(screen.getByRole('button', { name: /^Ciente$/ }));

    expect(InjuryClearanceService.darCiencia).toHaveBeenCalledWith('a1');
    await waitFor(() => expect(onDecidido).toHaveBeenCalledWith('a1'));
    expect(screen.queryByRole('button', { name: /manter restrição/i })).not.toBeInTheDocument();
  });

  it('Manter restrição envia a observação digitada (CA44)', async () => {
    render(<InjuryDecisionActions atletaId="a1" motivos={['LIBERACAO_SOLICITADA']} onDecidido={onDecidido} />);

    await userEvent.type(screen.getByLabelText(/observação/i), 'mais uma semana');
    await userEvent.click(screen.getByRole('button', { name: /manter restrição/i }));

    expect(InjuryClearanceService.manterRestricao).toHaveBeenCalledWith('a1', 'mais uma semana');
    await waitFor(() => expect(onDecidido).toHaveBeenCalledWith('a1'));
  });

  it('Manter restrição sem texto não leva observação (CA44)', async () => {
    render(<InjuryDecisionActions atletaId="a1" motivos={['LIBERACAO_SOLICITADA']} onDecidido={onDecidido} />);

    await userEvent.click(screen.getByRole('button', { name: /manter restrição/i }));

    expect(InjuryClearanceService.manterRestricao).toHaveBeenCalledWith('a1', undefined);
  });

  it('Liberar com pedido em qualquer posição do primaryReason (CA32)', async () => {
    render(<InjuryDecisionActions atletaId="a1" motivos={['INATIVIDADE', 'LIBERACAO_SOLICITADA']} onDecidido={onDecidido} />);

    await userEvent.click(screen.getByRole('button', { name: /^Liberar$/ }));

    expect(InjuryClearanceService.liberar).toHaveBeenCalledWith('a1', undefined);
    await waitFor(() => expect(onDecidido).toHaveBeenCalledWith('a1'));
  });

  it('409 LESAO_REPORTADA_NAO_VISTA mostra o aviso e não recarrega a fila', async () => {
    vi.mocked(InjuryClearanceService.liberar).mockRejectedValue(erro409('LESAO_REPORTADA_NAO_VISTA'));
    render(<InjuryDecisionActions atletaId="a1" motivos={['LIBERACAO_SOLICITADA', 'LESAO_REPORTADA']} onDecidido={onDecidido} />);

    await userEvent.click(screen.getByRole('button', { name: /^Liberar$/ }));

    expect(await screen.findByText(/dê ciência antes de liberar/i)).toBeInTheDocument();
    expect(onDecidido).not.toHaveBeenCalled();
  });

  it('falha genérica mostra erro e mantém os botões', async () => {
    vi.mocked(InjuryClearanceService.darCiencia).mockRejectedValue(new Error('boom'));
    render(<InjuryDecisionActions atletaId="a1" motivos={['LESAO_REPORTADA']} onDecidido={onDecidido} />);

    await userEvent.click(screen.getByRole('button', { name: /^Ciente$/ }));

    expect(await screen.findByText(/não foi possível concluir/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Ciente$/ })).toBeEnabled();
    expect(onDecidido).not.toHaveBeenCalled();
  });
});
