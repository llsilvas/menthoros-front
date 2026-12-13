import { test, expect } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Rodapé da sidebar com rótulos — `fix-coach-sidebar-tenant-duplicate` (GAP-187, A6/N6).
 *
 * Os rótulos "Treinador" e "Assessoria" somam altura a um rodapé que não encolhe (`flexShrink: 0`).
 * O pior caso é tela baixa com nomes longos: o rodapé não pode subir por cima da navegação, e os
 * nomes têm de seguir truncados numa linha. Só o navegador real mede isso.
 */

const LONGO_COACH = 'Treinadora Com Um Nome Completo Bem Comprido Para Testar Ab'
const LONGO_ASSESSORIA = 'Assessoria Esportiva De Corrida Com Nome Extenso Para Teste'

const ME = {
  id: 'coach-1',
  nome: LONGO_COACH,
  email: 'coach@test.dev',
  roles: ['TECNICO'],
  assessoria: { id: 'tenant-uuid', nome: LONGO_ASSESSORIA },
  lgpdConsentGranted: true,
  lgpdCurrentPolicyVersion: '2026-06-30',
  lgpdCurrentTermsVersion: '2026-06-30',
  lgpdAcceptedPolicyVersion: '2026-06-30',
  lgpdAcceptedTermsVersion: '2026-06-30',
  onboardingConcluido: true,
}

test.use({ viewport: { width: 1280, height: 600 } })

test('tela baixa e nomes longos: rótulos visíveis, rodapé abaixo da navegação e nomes truncados', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/users/me**', (route) => route.fulfill({ json: ME }))
  // O inbox lê `dashboard.roster.items`: o `[]` genérico derruba a página quando chega antes da asserção.
  await page.route('**/api/v1/coach/dashboard*', (route) =>
    route.fulfill({
      json: {
        generatedAt: '2026-08-15T12:00:00Z',
        summary: { kpis: { totalAtletas: 0, ativos: 0, emAtencao: 0, treinosPlanejadosSemana: 0 }, atletasExibidos: 0, itensFilaAtencao: 0 },
        roster: { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 },
        attentionQueue: [],
      },
    }),
  )
  await autenticarComPkce(page, { roles: ['TECNICO'] })

  await page.goto('/#/coach/inbox')
  const rodapeCoach = page.getByTestId('rodape-treinador')
  const seletor = page.getByTestId('seletor-assessoria')
  await expect(rodapeCoach.getByText('Treinador', { exact: true })).toBeVisible()
  await expect(seletor.getByText('Assessoria', { exact: true })).toBeVisible()

  const ultimoItem = page.getByRole('navigation', { name: 'Coach navigation' }).getByRole('listitem').last()
  const caixaItem = await ultimoItem.boundingBox()
  const caixaRodape = await rodapeCoach.boundingBox()
  expect(caixaItem && caixaRodape).toBeTruthy()
  expect(caixaRodape!.y).toBeGreaterThanOrEqual(caixaItem!.y + caixaItem!.height)

  for (const nome of [rodapeCoach.getByText(LONGO_COACH), seletor.getByText(LONGO_ASSESSORIA)]) {
    const medida = await nome.evaluate((el) => {
      const estilo = getComputedStyle(el)
      return {
        truncado: el.scrollWidth > el.clientWidth,
        reticencias: estilo.textOverflow,
        altura: el.getBoundingClientRect().height,
        linha: parseFloat(estilo.lineHeight) || parseFloat(estilo.fontSize) * 1.2,
      }
    })
    expect(medida.truncado).toBe(true)
    expect(medida.reticencias).toBe('ellipsis')
    expect(medida.altura).toBeLessThanOrEqual(medida.linha * 1.5)
  }
})
