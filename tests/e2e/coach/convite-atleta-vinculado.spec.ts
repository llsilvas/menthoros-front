import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * E2E da change block-invite-for-linked-athlete: o treinador tenta convidar um atleta que já tem
 * conta e o roster explica o motivo. O corpo do 409 carrega `code`; o 409 da corrida de emissões
 * não, e esse segue com a mensagem genérica (o front decide pelo `code`, nunca só pelo status).
 */

const ATLETA = { atletaId: 'atleta-e2e-1', nome: 'Carla Oliveira' }

async function abrirRosterEConfirmarConvite(page: Page, corpoDoErro: Record<string, unknown>) {
  await page.route('**/api/v1/users/me**', (route) =>
    route.fulfill({
      json: {
        id: 'coach-1',
        nome: 'Coach',
        email: 'coach@test.dev',
        roles: ['TECNICO'],
        assessoria: { id: 'tenant-uuid', nome: 'Assessoria Teste' },
        lgpdConsentGranted: true,
        lgpdCurrentPolicyVersion: '2026-06-30',
        lgpdCurrentTermsVersion: '2026-06-30',
        lgpdAcceptedPolicyVersion: '2026-06-30',
        lgpdAcceptedTermsVersion: '2026-06-30',
        onboardingConcluido: true,
      },
    }),
  )
  await page.route('**/api/v1/coach/attention-queue', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/coach/planos/revisao*', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/coach/atletas', (route) =>
    route.fulfill({ json: [{ ...ATLETA, status: 'active', weeklyVolume: 48 }] }),
  )
  await page.route(`**/api/v1/atletas/${ATLETA.atletaId}/convite`, (route) =>
    route.fulfill({ status: 409, json: { status: 409, error: 'Conflict', ...corpoDoErro } }),
  )
  await autenticarComPkce(page, { roles: ['TECNICO'] })

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/#/coach/athletes')
  await expect(page.getByText(ATLETA.nome)).toBeVisible()
  await page.locator('[data-field="actions"] button').first().click()
  await page.getByRole('menuitem', { name: 'Enviar convite' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar' }).click()
}

test('treinador: convite a atleta que já tem conta explica o motivo', async ({ page }) => {
  await abrirRosterEConfirmarConvite(page, {
    code: 'ATLETA_JA_VINCULADO',
    message: 'Este atleta já tem conta de acesso; ele deve entrar pelo login, não por um novo convite',
  })

  await expect(
    page.getByText('Carla Oliveira já tem conta de acesso. Peça para entrar pelo login; um novo convite não é necessário.'),
  ).toBeVisible()
})

test('treinador: 409 da corrida de emissões (sem code) não diz que o atleta já tem conta', async ({ page }) => {
  await abrirRosterEConfirmarConvite(page, {
    message: 'Já existe um convite sendo emitido para este atleta; tente de novo',
  })

  await expect(page.getByText('Não foi possível enviar o convite.')).toBeVisible()
  await expect(page.getByText(/já tem conta de acesso/i)).toHaveCount(0)
})
