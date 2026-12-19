import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * add-injury-clearance-flow, task 4.4: o atleta pede a liberação e o coach decide no card do Inbox.
 *
 * Sem backend real, o spec prova o fluxo do front (rotas, estado, chamadas); o contrato é das `*IT`
 * do backend. Duas sessões = dois `browserContext`, ligados por um estado em memória criado no teste.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const LGPD = {
  lgpdConsentGranted: true,
  lgpdCurrentPolicyVersion: '2026-06-30',
  lgpdCurrentTermsVersion: '2026-06-30',
  lgpdAcceptedPolicyVersion: '2026-06-30',
  lgpdAcceptedTermsVersion: '2026-06-30',
  onboardingConcluido: true,
}

interface Estado {
  temLesao: boolean
  pedidoPendente: boolean
  chamadas: string[]
}

async function mockarAtleta(page: Page, estado: Estado) {
  // O coringa vai primeiro: no Playwright, a rota registrada por último vence.
  await page.route('**/api/v1/**', (route) => route.fulfill(json([])))
  await page.route('**/api/v1/users/me**', (route) =>
    route.fulfill(json({ id: 'u-atleta', nome: 'Marina Teste', email: 'marina@teste.com', avatarUrl: null, assessoria: { id: 't', nome: 'Corridas Serra' }, ...LGPD })),
  )
  await page.route('**/api/v1/atletas/me/home', (route) =>
    route.fulfill(json({
      hoje: hoje(),
      proximoTreino: null,
      metricasChave: { ctl: 48, atl: 40, tsb: 8, tss: 52, statusForma: 'FORMA_IDEAL' },
      temLesao: estado.temLesao,
      descricaoLesao: estado.temLesao ? 'dor no joelho' : undefined,
    })),
  )
  await page.route('**/api/v1/checkins/atleta-uuid/atual', (route) => route.fulfill({ status: 204, body: '' }))
  await page.route('**/api/v1/atletas/me/season-plan', (route) => route.fulfill({ status: 204, body: '' }))
  await page.route('**/api/v1/atletas/me/lesao/sinal-liberacao', (route) => {
    estado.pedidoPendente = true
    estado.chamadas.push(`atleta:pedido:${route.request().postData()}`)
    return route.fulfill({ status: 204, body: '' })
  })
}

async function mockarCoach(page: Page, estado: Estado) {
  await page.route('**/api/v1/**', (route) => route.fulfill(json([])))
  await page.route('**/api/v1/users/me**', (route) =>
    route.fulfill(json({ id: 'coach-uuid', nome: 'Coach Teste', email: 'coach@teste.com', avatarUrl: null, assessoria: { id: 't', nome: 'Corridas Serra' }, ...LGPD })),
  )
  await page.route('**/api/v1/atletas/**', (route) => route.fulfill(json({})))
  await page.route('**/api/v1/coach/dashboard*', (route) =>
    route.fulfill(json({
      generatedAt: '2026-12-18T12:00:00Z',
      summary: { kpis: { totalAtletas: 1, ativos: 1, emAtencao: 1, treinosPlanejadosSemana: 0 }, atletasExibidos: 1, itensFilaAtencao: estado.pedidoPendente ? 1 : 0 },
      roster: { items: [{ atletaId: 'a1', nome: 'Marina Teste', status: 'active', weeklyVolume: 30, aderenciaPercentual: 80, lastActivity: '2026-12-16' }], page: 0, size: 10, totalElements: 1, totalPages: 1 },
      attentionQueue: estado.pedidoPendente
        ? [{
            atletaId: 'a1', athleteName: 'Marina Teste', severity: 'ALTA', priorityScore: 95,
            primaryReason: 'LIBERACAO_SOLICITADA', motivos: ['LIBERACAO_SOLICITADA'],
            suggestedAction: 'Decidir sobre o pedido de liberação.', generatedAt: '2026-12-18T12:00:00Z', evidence: [],
          }]
        : [],
    })),
  )
  await page.route('**/api/v1/atletas/a1/lesao/liberacao', (route) => {
    estado.temLesao = false
    estado.pedidoPendente = false
    estado.chamadas.push('coach:liberou')
    return route.fulfill({ status: 204, body: '' })
  })
}

test('atleta pede liberação, o pedido chega ao Inbox e o coach libera no card', async ({ page, browser, baseURL }) => {
  const estado: Estado = { temLesao: true, pedidoPendente: false, chamadas: [] }

  const contextoAtleta = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })
  const paginaAtleta = await contextoAtleta.newPage()
  await autenticarComPkce(paginaAtleta, { roles: ['ATLETA'] })
  await mockarAtleta(paginaAtleta, estado)
  await paginaAtleta.goto('/#/athlete/home')
  // O bloco de lesão vive no check-in inline (D11): abre-se o check-in primeiro.
  await paginaAtleta.getByRole('button', { name: /fazer check-in/i }).click()
  await paginaAtleta.getByRole('button', { name: /estou sem dor/i }).click()
  await expect.poll(() => estado.chamadas).toEqual(['atleta:pedido:{"tipo":"SEM_DOR"}'])
  await contextoAtleta.close()

  await autenticarComPkce(page, { roles: ['PROPRIETARIO', 'TECNICO'] })
  await mockarCoach(page, estado)
  await page.goto('/#/coach/inbox')
  await page.getByRole('button', { name: /marina teste/i }).first().click()
  await expect(page.getByRole('button', { name: /manter restrição/i })).toBeVisible()
  await expect(page.getByText('Modo seguro', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: /^Liberar$/ }).click()

  await expect.poll(() => estado.chamadas).toContain('coach:liberou')
  await expect(page.getByRole('button', { name: /^Liberar$/ })).toHaveCount(0)
  expect(estado.temLesao).toBe(false)
})
