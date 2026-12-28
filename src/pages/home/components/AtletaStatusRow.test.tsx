import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AtletaStatusRow from './AtletaStatusRow';

vi.mock('../../../components/features/planos/planosDialog', () => ({ default: () => null }));
vi.mock('../../../components/features/provas/ProvasDialog', () => ({ default: () => null }));
vi.mock('../../../components/features/strava/SyncStravaButton', () => ({ default: () => null }));

describe('AtletaStatusRow', () => {
  it('abre com atleta só com nome e e-mail', () => {
    render(<AtletaStatusRow atleta={{ id: 'm1', nome: 'Mina Costa', nivelExperiencia: 'INICIANTE', temLesao: false }} />);

    expect(screen.getByText('Mina Costa')).toBeInTheDocument();
    expect(screen.getByText('Sem Rotina')).toBeInTheDocument();
  });
});
