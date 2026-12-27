import { test, expect } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Edição de atleta envia só o alterado (fix-athlete-update-preserves-fields, CA2).
 *
 * **Por que E2E.** O PUT preserva o que não vai; um campo reenviado por engano poderia liberar uma
 * lesão registrada depois de o diálogo abrir. Aqui se afirma o corpo que chega à API.
 */
const ATLETA_ID = '33333333-3333-3333-3333-333333333333'
const ATLETA = {
  id: ATLETA_ID,
  nome: 'Ana Silva',
  email: 'ana@test.dev',
  dataNascimento: '1993-05-15',
  sexo: 'FEMININO',
  pesoKg: 60,
  alturaCm: 165,
  objetivo: 'Correr 10K',
  nivelExperiencia: 'INTERMEDIARIO',
  diasDisponiveis: ['SEGUNDA', 'QUARTA'],
  diaPreferidoLongo: 'QUARTA',
  temLesao: false,
}

test('editar o nome manda só o nome no PUT', async ({ page }) => {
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
    route.fulfill({ json: [{ atletaId: ATLETA_ID, nome: ATLETA.nome, status: 'active', weeklyVolume: 48 }] }),
  )
  let corpo: unknown
  await page.route(`**/api/v1/atletas/${ATLETA_ID}`, async (route) => {
    if (route.request().method() === 'PUT') corpo = route.request().postDataJSON()
    await route.fulfill({ json: ATLETA })
  })
  await autenticarComPkce(page, { roles: ['TECNICO'] })

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/#/coach/athletes')
  await page.locator('[data-field="actions"] button').first().click()
  await page.getByRole('menuitem', { name: 'Editar' }).click()
  await page.getByLabel('Nome *').fill('Ana Souza')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()

  await expect.poll(() => corpo).toEqual({ nome: 'Ana Souza' })
})
