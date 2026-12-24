import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import CoachAthleteProfilePage from './CoachAthleteProfilePage';
import { SugestaoService } from '../../../api/services/SugestaoService';
import * as useAthleteProfileModule from '../../../hooks/useAthleteProfile';
import * as useWeeklyReviewModule from '../hooks/useWeeklyAthleteReview';
import { useEnviarKudos } from '../../../hooks/useEnviarKudos';
import { useCoachAthleteRaces } from '../hooks/useCoachAthleteRaces';
import { useUserInfo } from '../../../hooks/useUserInfo';
import { ContratoAtletaService } from '../../../api/services/ContratoAtletaService';
import { CoachAthleteZonesService } from '../../../api/services/CoachAthleteZonesService';
import type { Prova } from '../../../types/Prova';
import type { AtletaPerfilCoachDto } from '../../../types/AtletaPerfilCoach';
import type { RevisaoSemanalOutputDto } from '../../../types/RevisaoSemanal';

vi.mock('../../../hooks/useAthleteProfile');
vi.mock('../hooks/useWeeklyAthleteReview');
vi.mock('../../../hooks/useEnviarKudos');
vi.mock('../hooks/useCoachAthleteRaces');
vi.mock('../../../hooks/useUserInfo');
vi.mock('../../../api/services/SugestaoService');
vi.mock('../../../api/services/ContratoAtletaService');
vi.mock('../../../api/services/CoachAthleteZonesService');
// O diálogo real puxa o DataGrid (CSS que o Vitest não carrega).
vi.mock('../../../components/features/provas/ProvasDialog', () => ({
    default: ({ atletaId, onClose }: { atletaId: string; onClose: () => void }) => (
        <button onClick={onClose}>dialogo-provas {atletaId}</button>
    ),
}));
vi.mock('../../athlete/components/PMCChart', () => ({
    default: () => <div data-testid="pmc-chart" />,
}));

// ── Stub ──────────────────────────────────────────────────────────────────────

const STUB_PROFILE: AtletaPerfilCoachDto = {
    atletaId: 'uuid-1',
    nomeAtleta: 'Ana Silva',
    objetivo: 'Maratona',
    proximaProva: null,
    nivelExperiencia: 'INTERMEDIARIO',
    pmc: [{ data: '2026-06-01', ctl: 50, atl: 55, tsb: -5, tss: 80 }],
    aderenciaSemanal: [
        { semanaInicio: '2026-06-08', totalPlanejado: 5, totalRealizado: 4, percentual: 80 },
    ],
    planoVigente: {
        planoId: 'plano-1',
        semanaInicio: '2026-06-16',
        semanaFim: '2026-06-22',
        reviewStatus: 'APROVADO',
        treinos: [
            { diaSemana: 'SEGUNDA', tipoTreino: 'FACIL', distanciaKm: 8, statusExecucao: 'REALIZADO' },
        ],
    },
    sinaisRecentes: [
        { motivo: 'ADERENCIA', severidade: 'MEDIA', geradoEm: '2026-06-15T10:00:00Z', acaoSugerida: 'Verificar rotina', sugestaoId: null },
    ],
    sugestoesRecentes: [
        { id: 'sug-1', tipo: 'NOVO_PLANO', status: 'PENDING', criadoEm: '2026-06-14T08:00:00Z' },
    ],
    recordes: [],
    melhoresEsforcos: [],
    melhoresEsforcosIntegracaoConectada: true,
    geradoEm: '2026-06-20T12:00:00Z',
    avisos: null,
};

function mockHook(overrides: Partial<ReturnType<typeof useAthleteProfileModule.useAthleteProfile>>) {
    vi.mocked(useAthleteProfileModule.useAthleteProfile).mockReturnValue({
        profile: null,
        isLoading: false,
        error: null,
        errorKind: null,
        fetchProfile: vi.fn(),
        ...overrides,
    });
}

function renderPage(atletaId = 'uuid-1', contexto?: Record<string, unknown>) {
    return render(
        <MemoryRouter initialEntries={[`/coach/athletes/${atletaId}`]}>
            <Routes>
                <Route element={<Outlet context={contexto} />}>
                    <Route path="/coach/athletes/:atletaId" element={<CoachAthleteProfilePage />} />
                </Route>
                <Route path="/coach/athletes/:atletaId/onboarding" element={<div>Onboarding</div>} />
                <Route path="/coach/athletes" element={<div>Roster</div>} />
                <Route path="/coach/inbox" element={<div>Inbox</div>} />
                <Route path="/coach/planos/revisao" element={<div>Revisão</div>} />
            </Routes>
        </MemoryRouter>
    );
}

function mockRaces(provas: Prova[], pendentes: Prova[], extra: Partial<ReturnType<typeof useCoachAthleteRaces>> = {}) {
    const value = {
        provas, pendentes, loading: false, acting: false, error: null,
        fetchRaces: vi.fn(), marcarCiente: vi.fn().mockResolvedValue(undefined),
        ...extra,
    };
    vi.mocked(useCoachAthleteRaces).mockReturnValue(value);
    return value;
}

// ── Tests ──────────────────────────────────────────────────────────────────────

describe('CoachAthleteProfilePage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // default: sem revisão (evita chamada real ao serviço nas demais asserções)
        vi.mocked(useWeeklyReviewModule.useWeeklyAthleteReview).mockReturnValue({
            revisao: null, isLoading: false, error: null, naoDisponivel: true, fetchRevisao: vi.fn(),
        });
        vi.mocked(useEnviarKudos).mockReturnValue({ enviar: vi.fn().mockResolvedValue(undefined), loading: false, error: null });
        mockRaces([], []);
        vi.mocked(useUserInfo).mockReturnValue({ roles: ['TECNICO'] });
        // Sem mock, a requisição real de zonas resolvia depois do teardown e o hook chamava setState
        // com o jsdom já destruído (run de push em develop, c83dffc).
        vi.mocked(CoachAthleteZonesService.getZonas).mockRejectedValue(new Error('sem zonas no teste'));
        vi.mocked(SugestaoService.detalhe).mockResolvedValue({
            id: 'sug-1',
            atletaId: 'uuid-1',
            athleteName: 'Ana Silva',
            tipo: 'NEW_PLAN',
            status: 'PENDING',
            confidence: 'HIGH',
            summary: 'Revisar volume e criar novo microciclo',
            reasoning: {
                rationale: 'O atleta entrou em fase de transição e precisa de um novo ajuste.',
                sourceRules: ['plan_transition'],
                confidence: 'HIGH',
            },
            createdAt: '2026-06-14T08:00:00Z',
            editadoPeloCoach: false,
            versao: 0,
            reviewedAt: undefined,
            expiresAt: '2026-06-21T08:00:00Z',
        });
    });

    it('exibe spinner enquanto isLoading=true e profile=null', () => {
        mockHook({ isLoading: true, profile: null });
        renderPage();
        expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('"Gerenciar provas" abre o diálogo e fechar recarrega perfil e provas', async () => {
        const fetchProfile = vi.fn();
        const { fetchRaces } = mockRaces([], []);
        mockHook({ profile: STUB_PROFILE, fetchProfile });
        const layout = { reviewFetchPendentes: vi.fn(), refetchQueue: vi.fn() };
        renderPage('uuid-1', layout);

        await userEvent.click(screen.getByRole('button', { name: 'Gerenciar provas' }));
        await userEvent.click(screen.getByRole('button', { name: 'dialogo-provas uuid-1' }));

        expect(fetchProfile).toHaveBeenCalled();
        expect(fetchRaces).toHaveBeenCalled();
        // a mudança pode reabrir o plano: fila e revisão do layout só carregam na montagem
        expect(layout.reviewFetchPendentes).toHaveBeenCalled();
        expect(layout.refetchQueue).toHaveBeenCalled();
    });

    it('exibe nome e nível do atleta após carregar', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText('Ana Silva')).toBeInTheDocument();
        expect(screen.getByText(/INTERMEDIARIO/i)).toBeInTheDocument();
    });

    it('exibe objetivo do atleta quando presente', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Maratona/i)).toBeInTheDocument();
    });

    it('não exibe dados de cobrança quando nextDueDate ausente', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.queryByText(/Vencimento:/i)).not.toBeInTheDocument();
    });

    it('CA14 — não renderiza a seção Cobrança para TECNICO e não chama o serviço de contrato', () => {
        vi.mocked(useUserInfo).mockReturnValue({ roles: ['TECNICO'] });
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.queryByText('Cobrança')).not.toBeInTheDocument();
        expect(ContratoAtletaService.getContract).not.toHaveBeenCalled();
    });

    it('CA14 — renderiza a seção Cobrança para PROPRIETARIO', async () => {
        vi.mocked(useUserInfo).mockReturnValue({ roles: ['TECNICO', 'PROPRIETARIO'] });
        vi.mocked(ContratoAtletaService.getContract).mockResolvedValue({
            id: 'contrato-1', athleteId: 'uuid-1', periodicity: 'MONTHLY', dueDay: 10,
            startDate: '2026-09-21', active: true, athleteNoticeEnabled: true, invoices: [],
        });
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(await screen.findByText('Cobrança')).toBeInTheDocument();
        expect(ContratoAtletaService.getContract).toHaveBeenCalledWith('uuid-1');
    });

    it('exibe data formatada e badge Vencido quando nextDueDate no passado', () => {
        mockHook({
            profile: {
                ...STUB_PROFILE,
                nextDueDate: '2026-06-01',
                billingStatus: 'OVERDUE',
            },
        });
        renderPage();
        expect(screen.getByText(/Vencimento: 01\/06\/2026/i)).toBeInTheDocument();
        expect(screen.getByText('Vencido')).toBeInTheDocument();
    });

    it('exibe badge Vence em breve quando billingStatus é DUE_SOON', () => {
        mockHook({
            profile: {
                ...STUB_PROFILE,
                nextDueDate: '2026-07-20',
                billingStatus: 'DUE_SOON',
            },
        });
        renderPage();
        expect(screen.getByText('Vence em breve')).toBeInTheDocument();
    });

    it('exibe a linha do relógio e abre o guia da marca em modo leitura', async () => {
        mockHook({ profile: { ...STUB_PROFILE, relogio: { marca: 'APPLE', modelo: 'Watch Ultra 2' } } });
        renderPage();

        expect(screen.getByText(/Relógio: Apple Watch · Watch Ultra 2/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'O que pedir ao atleta' }));
        expect(await screen.findByRole('dialog')).toHaveTextContent(/Intervals\.icu Companion/);
    });

    it('sem relogio no perfil: "Relógio não informado"; com aviso "relogio": "indisponível"', () => {
        mockHook({ profile: { ...STUB_PROFILE } });
        const { unmount } = renderPage();
        expect(screen.getByText('Relógio não informado')).toBeInTheDocument();
        unmount();

        mockHook({ profile: { ...STUB_PROFILE, avisos: ['relogio'] } });
        renderPage();
        expect(screen.getByText('Relógio indisponível')).toBeInTheDocument();
    });

    it('exibe seção PMC Chart', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Performance Management Chart/i)).toBeInTheDocument();
    });

    it('exibe seção Plano da semana', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Plano da semana/i)).toBeInTheDocument();
    });

    it('exibe seção Aderência', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Aderência/i)).toBeInTheDocument();
    });

    it('exibe seção Sinais recentes', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Sinais recentes/i)).toBeInTheDocument();
    });

    it('exibe seção Sugestões recentes', () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(screen.getByText(/Sugestões recentes/i)).toBeInTheDocument();
    });

    it('exibe seção Treinos recentes com o feedback do atleta', () => {
        mockHook({ profile: {
            ...STUB_PROFILE,
            realizadosRecentes: [{
                id: 'r1', dataTreino: '2026-08-27', tipoTreino: 'FACIL',
                fonteDados: { value: 'MANUAL', label: 'Manual' },
                duracaoMin: 40, percepcaoEsforco: 6, feedbackRegistradoEm: '2026-08-27T19:00:00',
            }],
        } });
        renderPage();
        expect(screen.getByText(/Treinos recentes/i)).toBeInTheDocument();
        expect(screen.getByText(/rpe 6/i)).toBeInTheDocument();
    });

    it('monta a revisão semanal — hook → adapter → card (props amarradas)', () => {
        mockHook({ profile: STUB_PROFILE });
        const revisao: RevisaoSemanalOutputDto = {
            planoSemanalId: 'p1',
            semanaInicio: '2026-06-16',
            semanaFim: '2026-06-22',
            recommendationType: 'PROGRESS',
            adherenceStatus: 'ALTA',
            completionRate: 95,
            sufficientData: true,
            weekOverWeekDelta: { primeiraSemana: true },
            geradaEm: '2026-06-22T10:00:00Z',
        };
        vi.mocked(useWeeklyReviewModule.useWeeklyAthleteReview).mockReturnValue({
            revisao, isLoading: false, error: null, naoDisponivel: false, fetchRevisao: vi.fn(),
        });
        renderPage();

        // Título do SectionCard + rótulo derivado pelo adapter (PROGRESS → "Progredir") renderizado
        // pelo card = wiring correto (inversão de prop mostraria skeleton/empty, não "Progredir").
        expect(screen.getByText('Revisão semanal')).toBeInTheDocument();
        expect(screen.getByText('Progredir')).toBeInTheDocument();
    });

    it('carrega o resumo completo das sugestões recentes', async () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        expect(await screen.findByText(/Revisar volume e criar novo microciclo/i)).toBeInTheDocument();
        expect(screen.getByText(/Alta/i)).toBeInTheDocument();
    });

    it('exibe alerta de erro genérico quando error está presente', () => {
        mockHook({ error: new Error('network'), profile: null });
        renderPage();
        expect(screen.getByRole('alert')).toBeInTheDocument();
        expect(screen.getByText(/Não foi possível carregar/i)).toBeInTheDocument();
    });

    it('exibe alerta de timeout quando errorKind é "timeout"', () => {
        mockHook({ error: new Error('timeout'), errorKind: 'timeout', profile: null });
        renderPage();
        expect(screen.getByText(/servidor demorou/i)).toBeInTheDocument();
    });

    it('exibe aviso de falha parcial quando avisos não vazio', () => {
        mockHook({ profile: { ...STUB_PROFILE, avisos: ['pmc', 'aderenciaSemanal'] } });
        renderPage();
        expect(screen.getByText(/pmc/i)).toBeInTheDocument();
    });

    // "Atletas", como na sidebar — "Roster" era anglicismo que só este botão usava.
    it('navega de volta à lista ao clicar em "Atletas"', async () => {
        mockHook({ profile: STUB_PROFILE });
        renderPage();
        fireEvent.click(screen.getByRole('button', { name: /atletas/i }));
        await waitFor(() => expect(screen.getByText('Roster')).toBeInTheDocument());
    });

    it('exibe plano AGUARDANDO_REVISAO com banner de revisão', () => {
        const perfilComPlanoAguardando: AtletaPerfilCoachDto = {
            ...STUB_PROFILE,
            planoVigente: {
                ...STUB_PROFILE.planoVigente!,
                reviewStatus: 'AGUARDANDO_REVISAO',
                treinos: [],
            },
        };
        mockHook({ profile: perfilComPlanoAguardando });
        renderPage();
        expect(screen.getByText(/aguardando revisão/i)).toBeInTheDocument();
    });

    it('exibe placeholder quando planoVigente é null', () => {
        mockHook({ profile: { ...STUB_PROFILE, planoVigente: null } });
        renderPage();
        expect(screen.getByText(/Nenhum plano gerado/i)).toBeInTheDocument();
    });

    it('navega para o onboarding do atleta ao clicar em "Preencher onboarding" (coach-como-proxy)', async () => {
        mockHook({ profile: STUB_PROFILE });
        const user = userEvent.setup();
        renderPage('uuid-1');

        await user.click(screen.getByRole('button', { name: /preencher onboarding/i }));

        expect(await screen.findByText('Onboarding')).toBeInTheDocument();
    });

    it('abre o KudosDialog ao clicar em "Reconhecer progresso"', async () => {
        mockHook({ profile: STUB_PROFILE });
        const user = userEvent.setup();
        renderPage();

        await user.click(screen.getByRole('button', { name: /reconhecer progresso/i }));

        expect(screen.getByText('Escolha o motivo do reconhecimento para este atleta.')).toBeInTheDocument();
    });

    it('envia o kudo com o atletaId da rota e fecha o dialog ao confirmar', async () => {
        mockHook({ profile: STUB_PROFILE });
        const enviar = vi.fn().mockResolvedValue(undefined);
        vi.mocked(useEnviarKudos).mockReturnValue({ enviar, loading: false, error: null });
        const user = userEvent.setup();
        renderPage('uuid-1');

        await user.click(screen.getByRole('button', { name: /reconhecer progresso/i }));
        await user.click(screen.getByRole('button', { name: /^reconhecer$/i }));

        expect(enviar).toHaveBeenCalledWith('uuid-1', { motivo: 'CONSISTENCIA' });
        await waitFor(() =>
            expect(screen.queryByText('Escolha o motivo do reconhecimento para este atleta.')).toBeNull(),
        );
    });

    describe('card Provas', () => {
        const PENDENTE: Prova = {
            id: 'prova-1', nomeProva: 'Maratona SP', dataProva: '2099-12-06', tipoProva: 'MARATONA', distancia: 'KM_42',
            provaAlvo: true, semanasPreparacao: 16, semanasFaltando: 8, preparacaoCurta: true,
            revisadaPeloCoach: false, motivoRevisao: 'NOVA',
        };

        it('item pendente mostra "Ciente"; clique chama marcarCiente e o marcador some', async () => {
            const marcarCiente = vi.fn().mockResolvedValue(undefined);
            const racesMock = mockRaces([PENDENTE], [PENDENTE], { marcarCiente });
            mockHook({ profile: STUB_PROFILE });
            const { unmount } = renderPage();

            const row = screen.getByTestId('coach-race-row');
            expect(row).toHaveAttribute('data-pendente', 'true');
            expect(row).toHaveTextContent('Maratona SP');
            expect(row).toHaveTextContent('Nova');
            expect(row).toHaveTextContent('Preparação curta');

            await userEvent.click(screen.getByRole('button', { name: /ciente/i }));
            expect(marcarCiente).toHaveBeenCalledWith('prova-1');

            racesMock.pendentes = [];
            racesMock.provas = [{ ...PENDENTE, revisadaPeloCoach: true, motivoRevisao: undefined }];
            vi.mocked(useCoachAthleteRaces).mockReturnValue({ ...racesMock });
            unmount();
            renderPage();
            expect(screen.getByTestId('coach-race-row')).toHaveAttribute('data-pendente', 'false');
            expect(screen.queryByRole('button', { name: /ciente/i })).toBeNull();
        });

        it('item revisado não mostra o botão', () => {
            mockRaces([{ ...PENDENTE, revisadaPeloCoach: true, motivoRevisao: undefined }], []);
            mockHook({ profile: STUB_PROFILE });
            renderPage();

            expect(screen.getByTestId('coach-race-row')).toHaveAttribute('data-pendente', 'false');
            expect(screen.queryByRole('button', { name: /ciente/i })).toBeNull();
        });
    });
});
