import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createHashRouter, RouterProvider } from 'react-router';
import { AdherenceBlock } from './AdherenceBlock';
import { buildAdherenceReading } from '../../adapters/buildProgressReadings';
import type { AthleteAderencia } from '../../../../types/AthleteProgress';

const HOJE = new Date(2026, 7, 26);

function renderBlock(aderencia: AthleteAderencia[]) {
  const router = createHashRouter([{ path: '/', element: <AdherenceBlock reading={buildAdherenceReading(aderencia, HOJE)!} /> }]);
  render(<RouterProvider router={router} />);
}

const semana = (semanaInicio: string, totalRealizado: number, totalPlanejado = 2): AthleteAderencia =>
  ({ semanaInicio, totalPlanejado, totalRealizado, percentual: 0 });

describe('AdherenceBlock', () => {
  it('3.6: mostra a contagem de pulos declarados ao lado do "N de M", sem mudar o N', () => {
    renderBlock([{ ...semana('2026-08-17', 1), declaredSkips: 1 }, semana('2026-08-24', 1)]);
    expect(screen.getByTestId('progress-adherence-count')).toHaveTextContent('2 de 4');
    expect(screen.getByTestId('progress-adherence-skips')).toHaveTextContent('1 pulo declarado');
  });

  it('3.6: sem o campo (API antiga) ou com zero, nada aparece', () => {
    renderBlock([semana('2026-08-17', 1), semana('2026-08-24', 1)]);
    expect(screen.queryByTestId('progress-adherence-skips')).toBeNull();
  });

  it('contagem com parcial em PT-BR: "2,5 de 4" e "1,5/2" (A7d)', () => {
    renderBlock([semana('2026-08-17', 1.5), semana('2026-08-24', 1)]);
    expect(screen.getByTestId('progress-adherence-count')).toHaveTextContent('2,5 de 4');
    expect(screen.getByText('1,5/2')).toBeInTheDocument();
  });

  it('sem parcial, inteiro sem casa decimal: "2 de 4"', () => {
    renderBlock([semana('2026-08-17', 1), semana('2026-08-24', 1)]);
    expect(screen.getByTestId('progress-adherence-count')).toHaveTextContent('2 de 4');
  });

  it('soma com ruído de ponto flutuante sai limpa: 0,1 + 0,2 → "0,3"', () => {
    renderBlock([semana('2026-08-17', 0.1), semana('2026-08-24', 0.2)]);
    expect(screen.getByTestId('progress-adherence-count')).toHaveTextContent('0,3 de 4');
  });

  it('a barra da semana aceita percentual decimal: 1,5 de 2 → 75%', () => {
    renderBlock([semana('2026-08-24', 1.5)]);
    const barras = screen.getAllByTestId('progress-week-bar');
    const preenchida = barras[3].querySelector(':scope > div > div') as HTMLElement;
    expect(preenchida).toHaveStyle({ height: '75%' });
  });
});
