import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ProvaFormDialog from './ProvaFormDialog';
import type { Prova } from '../../../types/Prova';

const MARATONA: Prova = {
    id: 'p1', nomeProva: 'Maratona SP', dataProva: '2027-04-11', tipoProva: 'MARATONA',
    distancia: 'KM_42', distanciaKm: 42.195, provaAlvo: true, tempoObjetivo: '03:45:00',
};

async function salvar(mudar: () => Promise<void> | void, prova: Prova = MARATONA) {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProvaFormDialog open onClose={vi.fn()} onSave={onSave} prova={prova} />);
    await mudar();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    return onSave.mock.calls[0][0];
}

describe('ProvaFormDialog — payload', () => {
    it('trocar a distância limpa a distanciaKm gravada', async () => {
        const payload = await salvar(async () => {
            await userEvent.click(screen.getByRole('combobox', { name: /distância/i }));
            await userEvent.click(screen.getByRole('option', { name: /21/ }));
        });

        expect(payload.distancia).toBe('KM_21');
        expect(payload.distanciaKm).toBeUndefined();
    });

    it('tempo objetivo sem segundos vai como HH:mm:ss', async () => {
        const payload = await salvar(() => {}, { ...MARATONA, tempoObjetivo: '03:30' });

        expect(payload.tempoObjetivo).toBe('03:30:00');
        expect(payload.distanciaKm).toBe(42.195);
    });

    it('tempo realizado sem segundos vai como HH:mm:ss', async () => {
        const payload = await salvar(() => {}, { ...MARATONA, foiRealizada: true, tempoRealizado: '03:40' });

        expect(payload.tempoRealizado).toBe('03:40:00');
    });
});
