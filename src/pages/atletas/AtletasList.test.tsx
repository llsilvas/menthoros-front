import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AtletasList from './AtletasList';
import { AtletasService } from '../../api/services/AtletasService';
import type { Atleta } from '../../types/Atleta';
import { CONFLICT_MESSAGE, buildApiError } from '../../test/apiError';

vi.mock('../../api/services/AtletasService');
vi.mock('../../components/features/planos/planosDialog', () => ({ default: () => null }));
vi.mock('../../components/features/provas/ProvasDialog', () => ({ default: () => null }));
vi.mock('../../components/features/projecao/GerarProjecaoDialog', () => ({ default: () => null }));
vi.mock('../../components/features/strava/SyncStravaButton', () => ({ default: () => null }));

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

const conflito = buildApiError(409, { message: CONFLICT_MESSAGE });
const RECUSAS = [
  { caso: '409', erro: conflito, esperado: CONFLICT_MESSAGE },
  { caso: '400 com fields', erro: buildApiError(400, { fields: { pesoKg: 'Peso máximo é 300kg' } }, 'Dados inválidos'), esperado: 'Revise os dados informados: Peso máximo é 300kg' },
  { caso: '400 com message', erro: buildApiError(400, { message: 'E-mail já usado' }, 'Dados inválidos'), esperado: 'E-mail já usado' },
  { caso: '500 com message', erro: buildApiError(500, { message: 'Erro interno' }), esperado: DEFAULT_MESSAGE },
];

type User = ReturnType<typeof userEvent.setup>;
const dialogo = () => within(screen.getByRole('dialog'));
const esperarFechar = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

async function abrirEdicao(user: User) {
  render(<AtletasList />);
  await screen.findByText('Ana Silva');
  await user.click(screen.getByTestId('EditOutlinedIcon').closest('button')!);
  await trocarNome(user, 'Ana Souza');
}

async function trocarNome(user: User, nome: string) {
  const campo = dialogo().getByLabelText('Nome *');
  await user.clear(campo);
  await user.type(campo, nome);
}

async function preencherCriacao(user: User) {
  render(<AtletasList />);
  await screen.findByText('Ana Silva');
  await user.click(screen.getByRole('button', { name: 'Novo Atleta' }));
  const d = dialogo();
  const escolher = async (campo: RegExp, opcao: string) => {
    await user.click(d.getByRole('combobox', { name: campo }));
    await user.click(screen.getByRole('option', { name: opcao }));
  };
  await user.type(d.getByLabelText('Nome *'), 'Carla Souza');
  await user.type(d.getByLabelText('E-mail *'), 'carla@exemplo.com');
  await user.type(d.getByLabelText('Data de nascimento'), '1993-05-15');
  await escolher(/sexo/i, 'Feminino');
  await user.type(d.getByLabelText('Peso'), '70');
  await user.type(d.getByLabelText('Altura'), '170');
  await user.type(d.getByLabelText('Objetivo'), 'Correr 10K');
  await escolher(/nível de experiência/i, 'Intermediário');
  await user.click(d.getByRole('button', { name: 'Terça' }));
  await escolher(/dia do treino longo/i, 'Terça');
}

const salvarEdicao = (user: User) => user.click(dialogo().getByRole('button', { name: 'Salvar alterações' }));

/** O único alerta da tela é o do diálogo: o banner da listagem não repete a recusa. */
async function esperarRecusaNoDialogo(mensagem: string, nome: string) {
  expect(await dialogo().findByText(mensagem)).toBeInTheDocument();
  expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(1);
  expect(dialogo().getByLabelText('Nome *')).toHaveValue(nome);
}

describe('AtletasList — recusa ao salvar', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(AtletasService.listarAtletas).mockResolvedValue([ANA]);
    vi.mocked(AtletasService.buscarAtletaPorId).mockResolvedValue(ANA);
    vi.mocked(AtletasService.atualizarAtleta).mockResolvedValue(ANA);
    vi.mocked(AtletasService.cadastraAtleta).mockResolvedValue(ANA);
  });

  it.each(RECUSAS)('edição, $caso: diálogo aberto com a mensagem, sem banner', async ({ erro, esperado }) => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(erro);
    const user = userEvent.setup();
    await abrirEdicao(user);
    await salvarEdicao(user);

    await esperarRecusaNoDialogo(esperado, 'Ana Souza');
  });

  it('criação, 409: mostra a mensagem do servidor, não "Atleta já existe"', async () => {
    vi.mocked(AtletasService.cadastraAtleta).mockRejectedValue(
      buildApiError(409, { message: CONFLICT_MESSAGE }, 'Atleta já existe'),
    );
    const user = userEvent.setup();
    await preencherCriacao(user);
    await user.click(dialogo().getByRole('button', { name: 'Adicionar atleta' }));

    await esperarRecusaNoDialogo(CONFLICT_MESSAGE, 'Carla Souza');
  });

  it('corrigir e salvar depois da recusa fecha e a lista mostra o valor novo', async () => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValueOnce(conflito);
    const user = userEvent.setup();
    await abrirEdicao(user);
    await salvarEdicao(user);
    await esperarRecusaNoDialogo(CONFLICT_MESSAGE, 'Ana Souza');

    vi.mocked(AtletasService.listarAtletas).mockResolvedValue([{ ...ANA, nome: 'Ana Lima' }]);
    await trocarNome(user, 'Ana Lima');
    await salvarEdicao(user);

    await esperarFechar();
    expect(AtletasService.atualizarAtleta).toHaveBeenLastCalledWith('a1', expect.objectContaining({ nome: 'Ana Lima' }));
    expect(screen.getByText('Ana Lima')).toBeInTheDocument();
  });

  it('cancelar depois da recusa fecha sem nova gravação', async () => {
    vi.mocked(AtletasService.atualizarAtleta).mockRejectedValue(conflito);
    const user = userEvent.setup();
    await abrirEdicao(user);
    await salvarEdicao(user);
    await esperarRecusaNoDialogo(CONFLICT_MESSAGE, 'Ana Souza');

    await user.click(dialogo().getByRole('button', { name: 'Cancelar' }));

    await esperarFechar();
    expect(AtletasService.atualizarAtleta).toHaveBeenCalledTimes(1);
  });

  it('gravou mas a recarga falhou: fecha e o banner mostra o erro de carregamento', async () => {
    const user = userEvent.setup();
    await abrirEdicao(user);
    vi.mocked(AtletasService.listarAtletas).mockRejectedValue(new Error('Falha ao listar'));
    await salvarEdicao(user);

    await esperarFechar();
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao listar');
  });
});

describe('AtletasList — atleta só com nome e e-mail', () => {
  it('lista o atleta mínimo sem dias nem objetivo', async () => {
    vi.mocked(AtletasService.listarAtletas).mockResolvedValue([
      { id: 'm1', nome: 'Mina Costa', email: 'mina@exemplo.com', nivelExperiencia: 'INICIANTE', temLesao: false },
    ]);
    render(<AtletasList />);

    expect(await screen.findByText('Mina Costa')).toBeInTheDocument();
    expect(screen.getByText('Sem rotina definida')).toBeInTheDocument();
  });
});
