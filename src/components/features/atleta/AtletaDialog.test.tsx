import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AtletaDialog from './AtletaDialog';
import type { Atleta } from '../../../types/Atleta';
import { CONFLICT_MESSAGE, buildApiError } from '../../../test/apiError';

function atletaCadastrado(extra: Partial<Atleta> = {}): Atleta {
  return {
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
    ...extra,
  } as Atleta;
}

type User = ReturnType<typeof userEvent.setup>;

const salvar = () => screen.getByRole('button', { name: /adicionar atleta|salvar alterações/i });
const chip = (label: string) => screen.getByRole('button', { name: label });
// Select do MUI vazio renderiza um espaço de largura zero; o valor real fica no input oculto
const valorSelect = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;

async function escolher(user: User, campo: RegExp, opcao: string) {
  await user.click(screen.getByRole('combobox', { name: campo }));
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: opcao }));
}

async function preencherCadastroCompleto(user: User) {
  await user.type(screen.getByLabelText('Nome *'), 'Ana Silva');
  await user.type(screen.getByLabelText('E-mail *'), 'ana@exemplo.com');
  await user.type(screen.getByLabelText('Data de nascimento'), '1993-05-15');
  await escolher(user, /sexo/i, 'Feminino');
  await user.type(screen.getByLabelText('Peso'), '70');
  await user.type(screen.getByLabelText('Altura'), '170');
  await user.type(screen.getByLabelText('Objetivo'), 'Correr 10K');
  await escolher(user, /nível de experiência/i, 'Intermediário');
  await user.click(chip('Terça'));
  await escolher(user, /dia do treino longo/i, 'Terça');
}

describe('AtletaDialog', () => {
  it('não renderiza mais os campos de plano/vencimento (CA15 — contrato move para CobrancaAtletaSection)', () => {
    render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} />);

    expect(screen.queryByRole('combobox', { name: /tipo de plano/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/vencimento do plano/i)).not.toBeInTheDocument();
  });

  it('salva sem enviar tipoPlanoAtleta/dataVencimentoPlano', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

    await preencherCadastroCompleto(user);
    await user.click(salvar());

    expect(onSave).toHaveBeenCalledWith(
      expect.not.objectContaining({
        tipoPlanoAtleta: expect.anything(),
        dataVencimentoPlano: expect.anything(),
      }),
    );
  });

  describe('edição — data de nascimento', () => {
    it('abre com a data cadastrada preenchida', () => {
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} atleta={atletaCadastrado()} />);

      expect(screen.getByLabelText('Data de nascimento')).toHaveValue('1993-05-15');
    });

    it('editar só o objetivo e salvar não reenvia a data', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atletaCadastrado()} />);

      const objetivo = screen.getByLabelText('Objetivo');
      await user.clear(objetivo);
      await user.type(objetivo, 'Meia maratona');
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith({ nome: 'Ana Silva', objetivo: 'Meia maratona' });
    });

    it('atleta sem data abre vazio e salva sem exigir a data', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atletaCadastrado({ dataNascimento: undefined })} />);

      expect(screen.getByLabelText('Data de nascimento')).toHaveValue('');
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith({ nome: 'Ana Silva' });
    });
  });

  describe('cadastro mínimo', () => {
    it('criação com nome e e-mail envia só isso, iniciante e sem lesão', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await user.type(screen.getByLabelText('Nome *'), 'Ana Silva');
      await user.type(screen.getByLabelText('E-mail *'), 'ana@exemplo.com');
      await user.click(salvar());

      expect(onSave.mock.calls[0][0]).toStrictEqual({
        nome: 'Ana Silva', email: 'ana@exemplo.com', nivelExperiencia: 'INICIANTE', temLesao: false,
      });
    });

    it('texto só com espaços e descrição de lesão escondida não vão no payload', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await user.type(screen.getByLabelText('Nome *'), 'Ana Silva');
      await user.type(screen.getByLabelText('E-mail *'), 'ana@exemplo.com');
      await user.type(screen.getByLabelText('Objetivo'), '   ');
      const lesao = screen.getByRole('checkbox', { name: /les/i });
      await user.click(lesao);
      await user.type(screen.getByRole('textbox', { name: /descrição da lesão/i }), 'joelho');
      await user.click(lesao);
      await user.click(salvar());

      expect(onSave.mock.calls[0][0]).toStrictEqual({
        nome: 'Ana Silva', email: 'ana@exemplo.com', nivelExperiencia: 'INICIANTE', temLesao: false,
      });
    });

    it('criação sem nome nem e-mail bloqueia', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await user.click(salvar());

      expect(await screen.findByText('Nome é obrigatório')).toBeInTheDocument();
      expect(screen.getByText('E-mail é obrigatório')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });

    it('edição de atleta mínimo leva só o campo alterado e o nome', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      const minimo: Atleta = { id: 'a1', nome: 'Ana Silva', nivelExperiencia: 'INICIANTE', temLesao: false };
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={minimo} />);

      await user.type(screen.getByLabelText('Objetivo'), 'Correr 10K');
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith({ nome: 'Ana Silva', objetivo: 'Correr 10K' });
    });

    it('edição não apaga em silêncio um campo já preenchido', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atletaCadastrado()} />);

      await user.clear(screen.getByLabelText('Peso'));
      await user.click(salvar());

      expect(await screen.findByText('Informe o peso')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });

    it('edição trocando um campo por espaços bloqueia', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atletaCadastrado()} />);

      await user.clear(screen.getByLabelText('Objetivo'));
      await user.type(screen.getByLabelText('Objetivo'), '   ');
      await user.click(salvar());

      expect(await screen.findByText('Objetivo é obrigatório')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });

    it('marcar a lesão na edição leva a descrição já gravada', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      const comDescricao = atletaCadastrado({ descricaoLesao: 'joelho' });
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={comDescricao} />);

      await user.click(screen.getByRole('checkbox', { name: /les/i }));
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith({ nome: 'Ana Silva', temLesao: true, descricaoLesao: 'joelho' });
    });

    it('edição abre com as escolhas do cadastro', () => {
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} atleta={atletaCadastrado()} />);

      expect(screen.getByRole('combobox', { name: /sexo/i })).toHaveTextContent('Feminino');
      expect(screen.getByRole('combobox', { name: /nível de experiência/i })).toHaveTextContent('Avançado');
      expect(screen.getByRole('combobox', { name: /dia do treino longo/i })).toHaveTextContent('Quarta');
      expect(screen.getByLabelText('Peso')).toHaveValue('70');
    });
  });

  describe('peso e altura', () => {
    it('aceita vírgula e envia número', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await preencherCadastroCompleto(user);
      await user.clear(screen.getByLabelText('Peso'));
      await user.type(screen.getByLabelText('Peso'), '72,5');
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ pesoKg: 72.5, alturaCm: 170 }));
    });

    it('zero bloqueia', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await preencherCadastroCompleto(user);
      await user.clear(screen.getByLabelText('Peso'));
      await user.type(screen.getByLabelText('Peso'), '0');
      await user.click(salvar());

      expect(await screen.findByText('Informe o peso')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });
  });

  describe('dias disponíveis e dia do longão', () => {
    it('sem dia marcado o longão fica desabilitado', () => {
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} />);

      expect(screen.getByRole('combobox', { name: /dia do treino longo/i })).toHaveAttribute('aria-disabled', 'true');
    });

    it('oferece só os dias marcados, com acento', async () => {
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} />);

      await user.click(chip('Terça'));
      await user.click(chip('Sábado'));
      await user.click(screen.getByRole('combobox', { name: /dia do treino longo/i }));

      const opcoes = within(screen.getByRole('listbox')).getAllByRole('option').map(o => o.textContent);
      expect(opcoes).toEqual(['Terça', 'Sábado']);
    });

    it('desmarcar o dia do longão limpa a escolha', async () => {
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} atleta={atletaCadastrado()} />);

      await user.click(chip('Quarta'));

      expect(valorSelect('diaPreferidoLongo')).toBe('');
    });

    it('desmarcar todos os dias de quem já tinha bloqueia', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atletaCadastrado()} />);

      await user.click(chip('Segunda'));
      await user.click(chip('Quarta'));
      await user.click(salvar());

      expect(await screen.findByText('Marque ao menos um dia')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });

    it('legado com longão fora dos dias mantém o valor como opção', async () => {
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} atleta={atletaCadastrado({ diaPreferidoLongo: 'DOMINGO' })} />);

      expect(screen.getByRole('combobox', { name: /dia do treino longo/i })).toHaveTextContent('Domingo');
      await user.click(screen.getByRole('combobox', { name: /dia do treino longo/i }));

      const opcoes = within(screen.getByRole('listbox')).getAllByRole('option').map(o => o.textContent);
      expect(opcoes).toEqual(['Domingo', 'Segunda', 'Quarta']);
    });

    it('envia os dias marcados pelos chips', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} />);

      await preencherCadastroCompleto(user);
      await user.click(chip('Sábado'));
      await user.click(salvar());

      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ diasDisponiveis: ['TERCA', 'SABADO'], diaPreferidoLongo: 'TERCA' }),
      );
    });
  });

  describe('copy', () => {
    it('não expõe texto interno de padronização', () => {
      render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} />);

      expect(screen.queryByText(/linguagem visual/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/padronizados/i)).not.toBeInTheDocument();
      expect(screen.getByText('Identificação')).toBeInTheDocument();
      expect(screen.getByText('Perfil físico e objetivo')).toBeInTheDocument();
      expect(screen.getByText('Disponibilidade e saúde')).toBeInTheDocument();
    });

    it('botão primário muda com o modo', () => {
      const { rerender } = render(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'Adicionar atleta' })).toBeInTheDocument();

      rerender(<AtletaDialog open onClose={vi.fn()} onSave={vi.fn()} atleta={atletaCadastrado()} />);
      expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeInTheDocument();
    });
  });

  describe('recusa ao salvar', () => {
    const DEFAULT_MESSAGE = 'Não foi possível salvar o atleta. Tente novamente.';
    const FIELDS = { pesoKg: 'Peso máximo é 300kg', alturaCm: 'Altura mínima é 100cm' };
    const FIELDS_MESSAGE = 'Revise os dados informados: Peso máximo é 300kg; Altura mínima é 100cm';

    const RECUSAS = [
      { caso: '409 com message', erro: buildApiError(409, { message: CONFLICT_MESSAGE }, 'Atleta já existe'), esperado: CONFLICT_MESSAGE },
      { caso: '400 com fields', erro: buildApiError(400, { status: 400, fields: FIELDS }, 'Dados inválidos'), esperado: FIELDS_MESSAGE },
      { caso: '500 com message', erro: buildApiError(500, { message: 'Erro interno do servidor' }), esperado: DEFAULT_MESSAGE },
    ];

    it.each(RECUSAS)('edição, $caso: mantém aberto com os valores e mostra a mensagem', async ({ erro, esperado }) => {
      const onClose = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={onClose} onSave={vi.fn().mockRejectedValue(erro)} atleta={atletaCadastrado()} />);

      await user.clear(screen.getByLabelText('Objetivo'));
      await user.type(screen.getByLabelText('Objetivo'), 'Meia maratona');
      await user.click(salvar());

      expect(await screen.findByRole('alert')).toHaveTextContent(esperado);
      expect(screen.getByLabelText('Objetivo')).toHaveValue('Meia maratona');
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each(RECUSAS)('criação, $caso: mantém aberto com os valores e mostra a mensagem', async ({ erro, esperado }) => {
      const onClose = vi.fn();
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={onClose} onSave={vi.fn().mockRejectedValue(erro)} />);

      await preencherCadastroCompleto(user);
      await user.click(salvar());

      expect(await screen.findByRole('alert')).toHaveTextContent(esperado);
      expect(screen.getByLabelText('Nome *')).toHaveValue('Ana Silva');
      expect(onClose).not.toHaveBeenCalled();
    });

    it('digitar apaga a mensagem; corrigir e salvar fecha', async () => {
      const onClose = vi.fn();
      const onSave = vi.fn().mockRejectedValueOnce(RECUSAS[0].erro).mockResolvedValueOnce(undefined);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={onClose} onSave={onSave} atleta={atletaCadastrado()} />);

      await user.click(salvar());
      expect(await screen.findByRole('alert')).toHaveTextContent(CONFLICT_MESSAGE);

      await user.type(screen.getByLabelText('Objetivo'), ' sub 50');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      await user.click(salvar());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ objetivo: 'Correr 10K sub 50' }));
    });

    it('cancelar depois da recusa fecha sem nova gravação', async () => {
      const onClose = vi.fn();
      const onSave = vi.fn().mockRejectedValue(RECUSAS[0].erro);
      const user = userEvent.setup();
      render(<AtletaDialog open onClose={onClose} onSave={onSave} atleta={atletaCadastrado()} />);

      await user.click(salvar());
      expect(await screen.findByRole('alert')).toHaveTextContent(CONFLICT_MESSAGE);
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledTimes(1);
    });
  });
});

describe('AtletaDialog — edição envia só o alterado', () => {
  async function editar(atleta: Atleta, agir: (user: User) => Promise<void>) {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<AtletaDialog open onClose={vi.fn()} onSave={onSave} atleta={atleta} />);
    await agir(user);
    await user.click(salvar());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    return onSave.mock.calls[0][0];
  }
  const caixa = () => screen.getByRole('checkbox', { name: /lesão/i });
  const descricao = () => screen.getByRole('textbox', { name: /descrição/i });

  it('mudar só o nome não envia lesão, e-mail nem os demais campos', async () => {
    const enviado = await editar(atletaCadastrado({ email: 'ana@exemplo.com' }), async (user) => {
      await user.type(screen.getByLabelText('Nome *'), ' Souza');
    });

    expect(enviado).toEqual({ nome: 'Ana Silva Souza' });
  });

  it('marcar e desmarcar o mesmo dia não conta como alteração', async () => {
    const enviado = await editar(atletaCadastrado(), async (user) => {
      await user.click(chip('Segunda'));
      await user.click(chip('Segunda'));
    });

    expect(enviado).toEqual({ nome: 'Ana Silva' });
  });

  it('marcar lesão, digitar e desmarcar não envia a descrição', async () => {
    const enviado = await editar(atletaCadastrado(), async (user) => {
      await user.click(caixa());
      await user.type(descricao(), 'joelho');
      await user.click(caixa());
    });

    expect(enviado).toEqual({ nome: 'Ana Silva' });
  });

  it('desmarcar uma lesão ativa envia a liberação', async () => {
    const enviado = await editar(atletaCadastrado({ temLesao: true, descricaoLesao: 'joelho' }), async (user) => {
      await user.click(caixa());
    });

    expect(enviado).toEqual({ nome: 'Ana Silva', temLesao: false });
  });

  it('apagar o e-mail envia vazio', async () => {
    const enviado = await editar(atletaCadastrado({ email: 'ana@exemplo.com' }), async (user) => {
      await user.clear(screen.getByLabelText(/e-mail/i));
    });

    expect(enviado).toEqual({ nome: 'Ana Silva', email: '' });
  });
});
