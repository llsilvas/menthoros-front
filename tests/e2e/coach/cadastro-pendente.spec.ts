import { test, expect } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Cadastro pendente — change `add-athlete-minimum-registration`.
 *
 * O treinador cadastra só com nome e e-mail, vê o que falta, o lote recusa com o motivo e a
 * liberação tira a pendência. API simulada: o que se prova aqui são os corpos enviados e o fluxo
 * na grade real.
 */

const COACH = {
  id: 'coach-1', nome: 'Coach', email: 'coach@test.dev', roles: ['TECNICO'],
  assessoria: { id: 'tenant-uuid', nome: 'Assessoria Teste' },
  lgpdConsentGranted: true,
  lgpdCurrentPolicyVersion: '2026-06-30', lgpdCurrentTermsVersion: '2026-06-30',
  lgpdAcceptedPolicyVersion: '2026-06-30', lgpdAcceptedTermsVersion: '2026-06-30',
  onboardingConcluido: true,
}
const MOTIVO = 'Cadastro pendente: falta onboarding ou liberação para treino.'

test('treinador: cadastro mínimo, pendência, recusa no lote e liberação', async ({ page }) => {
  let atleta: Record<string, unknown> | undefined
  let criado: Record<string, unknown> | undefined
  let liberacao: Record<string, unknown> | undefined

  await page.route('**/api/**', (r) => r.fulfill({ json: [] }))
  await page.route('**/api/v1/users/me**', (r) => r.fulfill({ json: COACH }))
  await page.route('**/api/v1/coach/atletas', (r) => r.fulfill({ json: atleta ? [atleta] : [] }))
  await page.route('**/api/v1/atletas', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: [] })
    criado = r.request().postDataJSON()
    atleta = {
      atletaId: 'a1', nome: 'Ana Silva', status: 'active', weeklyVolume: 0, hasPendingSuggestion: false,
      pendingFields: ['onboarding'], registrationBlocked: true,
    }
    return r.fulfill({ status: 201, json: { id: 'a1', ...criado } })
  })
  await page.route('**/api/v1/coach/planos/gerar-lote', (r) => r.fulfill({ status: 202, json: { jobId: 'j1', totalAtletas: 1 } }))
  await page.route('**/api/v1/coach/planos/lote/j1', (r) => r.fulfill({
    json: {
      jobId: 'j1', status: 'CONCLUIDO_COM_ERROS', totalAtletas: 1, gerados: 0, erros: 1,
      geradosDetalhes: [], errosDetalhes: [{ atletaId: 'a1', motivo: MOTIVO }],
    },
  }))
  await page.route('**/api/v1/atletas/a1/release', (r) => {
    liberacao = r.request().postDataJSON()
    atleta = { ...atleta, pendingFields: [], registrationBlocked: false }
    return r.fulfill({ status: 204, body: '' })
  })

  await autenticarComPkce(page, { roles: ['TECNICO'] })
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/#/coach/athletes')

  await page.getByRole('button', { name: 'Adicionar' }).click()
  await page.getByRole('dialog').getByLabel('Nome').fill('Ana Silva')
  await page.getByRole('dialog').getByLabel('E-mail').fill('ana@exemplo.com')
  await page.getByRole('button', { name: 'Adicionar atleta' }).click()

  await expect(page.getByText('Cadastro pendente: falta onboarding ou liberação para treino')).toBeVisible()
  expect(criado).toEqual({ nome: 'Ana Silva', email: 'ana@exemplo.com', nivelExperiencia: 'INICIANTE', temLesao: false })

  await page.locator('[data-field="__check__"] input').last().check()
  await page.getByRole('button', { name: 'Gerar planos (1)' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^(gerar|confirmar)/i }).click()
  await page.getByRole('dialog').getByRole('button', { name: /ver detalhes dos erros/i }).click()
  await expect(page.getByRole('dialog').getByText(MOTIVO)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // a linha mostra o resultado da geração por alguns segundos; o menu segue disponível
  await page.locator('[data-field="actions"] button').first().click()
  await page.getByRole('menuitem', { name: 'Liberar para treino' }).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Não' }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Liberar' }).click()

  await expect(page.getByText('Ana Silva liberado para treino.')).toBeVisible()
  await expect(page.getByText(/cadastro pendente: falta/i)).toHaveCount(0)
  expect(liberacao).toEqual({ temLesao: false })
})
