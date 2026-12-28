import { useCallback, useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import CoachAthletesPage from './CoachAthletesPage';
import { useCoachRoster } from '../../../hooks/useCoachRoster';
import { AtletasService } from '../../../api/services/AtletasService';
import type { Atleta } from '../../../types/Atleta';
import type { CoachAtletaResumo } from '../../../types/Coach';
import { CONFLICT_MESSAGE, buildApiError } from '../../../test/apiError';

vi.mock('../../../hooks/useCoachRoster');
vi.mock('../../../api/services/AtletasService');
vi.mock('@mui/x-data-grid', () => import('../../../test/dataGridStub'));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useOutletContext: () => ({ reviewFetchPendentes: async () => undefined }),
}));

const DEFAULT_MESSAGE = 'Não foi possível salvar o atleta. Tente novamente.';
const ANA: Atleta = {
  id: 'a1',
  nome: 'Ana Silva',
  dataNascimento: '1993-05-15',
  sexo: 'FEMININO',
  pesoKg: 70,
  alturaCm: 170,
  objetivo: 'Correr 10K',
  nivelExperiencia: 'AVANCADO',
  diasDisponiveis: ['SEGUNDA', 'QUARTA'],
  diaPreferidoLongo: 'QUARTA',
  temLesao: false,
} as Atleta;
const LINHA: CoachAtletaResumo = {
  atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 32, ctl: 50, atl: 48, tsb: 2,
  fase: 'BASE', lastActivity: '2026-06-24', hasPendingSuggestion: false,
};

let rosterDoServidor: CoachAtletaResumo[];
const buscarRoster = vi.fn();

/** Como o hook real: a grade só muda quando a página chama `fetchRoster`. */
function useFakeRoster() {
  const [roster, setRoster] = useState<CoachAtletaResumo[]>([]);
  const fetchRoster = useCallback(async () => {
    buscarRoster();
    setRoster(rosterDoServidor);
  }, []);
  return { roster, loading: false, error: null, fetchRoster };
}

type User = ReturnType<typeof userEvent.setup>;
const dialogo = () => within(screen.getByRole('dialog'));
const campo = (label: string) => dialogo().getByLabelText(label);
const esperarFechar = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const salvarEdicao = (user: User) => user.click(dialogo().getByRole('button', { name: 'Salvar alterações' }));

async function trocar(user: User, label: string, valor: string) {
  await user.clear(campo(label));
  await user.type(campo(label), valor);
}

function renderPage() {
  render(<MemoryRouter><CoachAthletesPage /></MemoryRouter>);
}

async function abrirEdicao(user: User) {
  renderPage();
  await user.click(await screen.findByRole('button', { name: 'Editar' }));
  await screen.findByRole('dialog');
}

async function preencherCriacao(user: User) {
  renderPage();
  await user.click(screen.getByRole('button', { name: 'Adicionar' }));
  const escolher = async (nome: RegExp, opcao: string) => {
    await user.click(dialogo().getByRole('combobox', { name: nome }));
    await user.click(screen.getByRole('option', { name: opcao }));
  };
  await user.type(campo('Nome *'), 'Carla Souza');
  await user.type(campo('E-mail *'), 'carla@exemplo.com');
  await user.type(campo('Data de nascimento'), '1993-05-15');
  await escolher(/sexo/i, 'Feminino');
  await user.type(campo('Peso'), '301');
  await user.type(campo('Altura'), '170');
  await user.type(campo('Objetivo'), 'Correr 10K');
  await escolher(/nível de experiência/i, 'Intermediário');
  await user.click(dialogo().getByRole('button', { name: 'Terça' }));
  await escolher(/dia do treino longo/i, 'Terça');
}

describe('CoachAthletesPage — recusa ao salvar atleta', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    rosterDoServidor = [LINHA];
    vi.mocked(useCoachRoster).mockImplementation(useFakeRoster);
    vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValue(ANA);
    vi.mocked(AtletasService.atualizarAtleta).mockResolvedValue(ANA);
    vi.mocked(AtletasService.cadastraAtleta).mockResolvedValue(ANA);
  });

  it.each([
    { caso: '409', erro: buildApiError(409, { message: CONFLICT_MESSAGE }), esperado: CONFLICT_MESSAGE },
    {
      caso: '400 com fields',
      erro: buildApiError(400, { fields: { pesoKg: 'Peso máximo é 300kg', alturaCm: 'Altura mínima é 100cm' } }, 'Dados inválidos'),
      esperado: 'Revise os dados informados: Peso máximo é 300kg; Altura mínima é 100cm',
    },
    { caso: '400 com message', erro: buildApiError(400, { message: 'E-mail já usado' }, 'Dados inválidos'), esperado: 'E-mail já usado' },
    { caso: '500 com message', erro: buildApiError(500, { message: 'Erro interno' }), esperado: DEFAULT_MESSAGE },
  ])('edição, $caso: diálogo aberto com os valores e a mensagem', async ({ erro, esperado }) => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(erro);
    const user = userEvent.setup();
    await abrirEdicao(user);
    await trocar(user, 'Peso', '301');
    await trocar(user, 'Altura', '99');
    await salvarEdicao(user);

    expect(await dialogo().findByRole('alert')).toHaveTextContent(esperado);
    expect(screen.queryByText(/Generic Error/)).not.toBeInTheDocument();
    expect(campo('Peso')).toHaveValue('301');
    expect(campo('Altura')).toHaveValue('99');
    expect(AtletasService.atualizarAtleta).toHaveBeenCalledWith('a1', expect.objectContaining({ pesoKg: 301, alturaCm: 99 }));
  });

  it.each([
    { caso: '409', erro: buildApiError(409, { message: CONFLICT_MESSAGE }, 'Atleta já existe'), esperado: CONFLICT_MESSAGE },
    {
      caso: '400 com fields',
      erro: buildApiError(400, { fields: { pesoKg: 'Peso máximo é 300kg' } }, 'Dados inválidos'),
      esperado: 'Revise os dados informados: Peso máximo é 300kg',
    },
  ])('criação, $caso: diálogo aberto com os valores e a mensagem', async ({ erro, esperado }) => {
    vi.mocked(AtletasService.cadastraAtleta).mockRejectedValue(erro);
    const user = userEvent.setup();
    await preencherCriacao(user);
    await user.click(dialogo().getByRole('button', { name: 'Adicionar atleta' }));

    expect(await dialogo().findByRole('alert')).toHaveTextContent(esperado);
    expect(campo('Nome *')).toHaveValue('Carla Souza');
  });

  it('corrigir e salvar depois da recusa fecha, recarrega o roster e a grade mostra o valor novo', async () => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValueOnce(buildApiError(409, { message: CONFLICT_MESSAGE }));
    const user = userEvent.setup();
    await abrirEdicao(user);
    await salvarEdicao(user);
    expect(await dialogo().findByRole('alert')).toHaveTextContent(CONFLICT_MESSAGE);

    rosterDoServidor = [{ ...LINHA, nome: 'Ana Souza' }];
    const buscasAntes = buscarRoster.mock.calls.length;
    await trocar(user, 'Nome *', 'Ana Souza');
    expect(dialogo().queryByRole('alert')).not.toBeInTheDocument();
    await salvarEdicao(user);

    await esperarFechar();
    expect(buscarRoster).toHaveBeenCalledTimes(buscasAntes + 1);
    expect(within(screen.getByTestId('row-a1')).getByText('Ana Souza')).toBeInTheDocument();
  });

  it('cancelar depois da recusa fecha sem nova gravação', async () => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(buildApiError(409, { message: CONFLICT_MESSAGE }));
    const user = userEvent.setup();
    await abrirEdicao(user);
    await salvarEdicao(user);
    expect(await dialogo().findByRole('alert')).toHaveTextContent(CONFLICT_MESSAGE);

    await user.click(dialogo().getByRole('button', { name: 'Cancelar' }));

    await esperarFechar();
    expect(AtletasService.atualizarAtleta).toHaveBeenCalledTimes(1);
  });
});
