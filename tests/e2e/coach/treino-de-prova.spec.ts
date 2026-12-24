import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Treino da prova é somente leitura — `fix-prova-treino-somente-leitura` (P4, P5).
 *
 * O RTL simula o `ProvasDialog`; aqui o diálogo real abre pelo card, salva a prova na API e a tela
 * relê o treino. O recálculo da duração é do backend: o fake só devolve o valor novo depois do PUT.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function mockarApis(page: Page) {
  const estado = { duracao: 'PT50M' }
  await page.setViewportSize({ width: 1440, height: 900 })
  await autenticarComPkce(page, { roles: ['TECNICO'] })
  await page.route('**/api/**', (route) => route.fulfill(json({})))
  await page.route('**/api/v1/coach/atletas/atleta-uuid/revisao-semanal', (route) => route.fulfill(json({}, 404)))
  await page.route('**/api/v1/coach/atletas/*/zonas', (route) => route.fulfill(json({}, 404)))
  await page.route('**/api/v1/users/me**', (route) => route.fulfill(json({
    id: 'coach-1', nome: 'Coach', email: 'coach@test.dev', roles: ['TECNICO'],
    assessoria: { id: 'tenant-uuid', nome: 'Assessoria Teste' }, lgpdConsentGranted: true,
    lgpdCurrentPolicyVersion: '2026-06-30', lgpdCurrentTermsVersion: '2026-06-30',
    lgpdAcceptedPolicyVersion: '2026-06-30', lgpdAcceptedTermsVersion: '2026-06-30',
    onboardingConcluido: true,
  })))
  await page.route('**/api/v1/coach/atletas/atleta-uuid/perfil', (route) => route.fulfill(json({
    atletaId: 'atleta-uuid', nomeAtleta: 'Marina Teste', objetivo: null, proximaProva: null,
    nivelExperiencia: null, pmc: [], aderenciaSemanal: [], sinaisRecentes: [], sugestoesRecentes: [],
    recordes: [], geradoEm: new Date().toISOString(), avisos: null,
    planoVigente: {
      planoId: 'plano-uuid', semanaInicio: '2026-11-02', semanaFim: '2026-11-08', reviewStatus: 'APROVADO',
      treinos: [{
        id: 't1', diaSemana: 'DOMINGO', tipoTreino: 'PROVA', distanciaKm: 10, duracaoMin: estado.duracao,
        statusExecucao: 'PENDENTE', editable: false, editRejection: 'PROVA_VINCULADA',
      }],
    },
  })))
  await page.route('**/api/v1/coach/planos/revisao*', (route) => {
    const status = new URL(route.request().url()).searchParams.get('status')
    return route.fulfill(json(status === 'AGUARDANDO_REVISAO' ? [{
      id: 'plano-uuid', atletaId: 'atleta-uuid', atletaNome: 'Marina Teste', semanaInicio: '2026-11-02',
      semanaFim: '2026-11-08', volumePlanejadoKm: 10, volumeRealizadoKm: 0, volumeAlvoKm: 10,
      status: 'PLANEJADO', reviewStatus: 'AGUARDANDO_REVISAO', objetivoSemanal: 'Semana de prova',
      treinosPlanejados: [{
        id: 't1', diaSemana: 'DOMINGO', tipoTreino: 'PROVA', distanciaKm: 10, duracaoMin: estado.duracao,
        descricao: '10K de teste', provaId: 'prova-1',
      }],
    }] : []))
  })
  await page.route('**/api/v1/atletas/atleta-uuid/provas**', (route) => {
    const prova = {
      id: 'prova-1', nomeProva: '10K de teste', dataProva: '2026-11-08', tipoProva: 'CORRIDA_RUA',
      distancia: 'KM_10', distanciaKm: 10, provaAlvo: false, statusProva: 'PLANEJADA', tempoObjetivo: '00:50:00',
    }
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { tempoObjetivo?: string }
      if (body.tempoObjetivo === '00:45:00') estado.duracao = 'PT45M'
      return route.fulfill(json({ ...prova, ...body }))
    }
    return route.fulfill(json(route.request().url().endsWith('/provas') ? [prova] : []))
  })
}

async function salvarTempoObjetivo(page: Page) {
  await page.getByRole('button', { name: 'Editar prova' }).click()
  await page.getByRole('menuitem', { name: 'Editar' }).or(page.getByRole('button', { name: 'Editar', exact: true })).click()
  await page.getByLabel('Tempo objetivo').fill('00:45:00')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog', { name: /editar prova/i })).toBeHidden()
  const provas = page.getByRole('dialog', { name: /provas de/i })
  await provas.getByRole('button', { name: 'Fechar', exact: true }).last().click()
  await expect(provas).toBeHidden()
}

test.describe('Coach — treino da prova', () => {
  for (const [tela, url] of [['perfil', '/#/coach/athletes/atleta-uuid'], ['revisão', '/#/coach/planos/revisao']]) {
    test(`${tela}: sem lápis, "Editar prova" salva o tempo objetivo e o card mostra a duração nova`, async ({ page }) => {
      await mockarApis(page)
      await page.goto(url)

      await expect(page.getByRole('button', { name: /editar treino/i })).toHaveCount(0)
      await expect(page.getByText('50min').or(page.getByText('50 min')).first()).toBeVisible()
      await salvarTempoObjetivo(page)

      await expect(page.getByText('45min').or(page.getByText('45 min')).first()).toBeVisible()
    })
  }
})
