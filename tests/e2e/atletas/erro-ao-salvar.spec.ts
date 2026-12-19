import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * E2E da change fix-atleta-edit-save-error: a recusa do servidor ao salvar o atleta aparece no
 * diálogo, que continua aberto. No treinador ela saía como "Generic Error: status: 409…"; no admin o
 * diálogo fechava e esse mesmo texto técnico ia para o banner da listagem.
 */

const ATLETA = {
  id: 'atleta-e2e-1',
  nome: 'Bruno Dias',
  idade: 32,
  dataNascimento: '1993-05-15',
  pesoKg: 70,
  alturaCm: 175,
  objetivo: 'Correr 10K',
  nivelExperiencia: 'INTERMEDIARIO',
  diasDisponiveis: ['SEGUNDA', 'QUARTA'],
  diaPreferidoLongo: 'QUARTA',
  temLesao: false,
  provas: [],
  email: 'bruno@teste.dev',
  sexo: 'MASCULINO',
}
const MENSAGEM = 'Operação não permitida: conflito de dados. Verifique os dados enviados e tente novamente.'

/** Primeiro PUT recusado com 409; os seguintes gravam. */
async function mockarAtleta(page: Page) {
  let puts = 0
  await page.route(`**/api/v1/atletas/${ATLETA.id}`, async (route) => {
    if (route.request().method() === 'PUT' && ++puts === 1) {
      await route.fulfill({ status: 409, json: { status: 409, error: 'Conflict', message: MENSAGEM } })
      return
    }
    await route.fulfill({ json: ATLETA })
  })
}

async function recusarCorrigirESalvar(page: Page) {
  const dialogo = page.getByRole('dialog')
  const objetivo = dialogo.getByLabel('Objetivo *')
  await objetivo.fill('Meia maratona')
  await dialogo.getByRole('button', { name: 'Salvar alterações' }).click()

  await expect(dialogo.getByText(MENSAGEM, { exact: true })).toBeVisible()
  await expect(objetivo).toHaveValue('Meia maratona')

  await objetivo.fill('Maratona')
  await dialogo.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(dialogo).toHaveCount(0)
}

test('treinador: 409 ao editar mostra a mensagem do servidor e permite corrigir', async ({ page }) => {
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
    route.fulfill({ json: [{ atletaId: ATLETA.id, nome: ATLETA.nome, status: 'active', weeklyVolume: 48 }] }),
  )
  await mockarAtleta(page)
  await autenticarComPkce(page, { roles: ['TECNICO'] })

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/#/coach/athletes')
  await expect(page.getByText(ATLETA.nome)).toBeVisible()
  await page.locator('[data-field="actions"] button').first().click()
  await page.getByRole('menuitem', { name: 'Editar' }).click()

  await recusarCorrigirESalvar(page)
})

test('admin: 409 ao editar mantém o diálogo aberto com a mensagem do servidor', async ({ page }) => {
  await page.route('**/api/v1/atletas', (route) => route.fulfill({ json: [ATLETA] }))
  await mockarAtleta(page)
  await autenticarComPkce(page, { roles: ['ADMIN'] })

  await page.goto('/#/atletas')
  await expect(page.getByText(ATLETA.nome)).toBeVisible()
  // O botão de editar não tem nome acessível; fica logo depois do de projeção.
  await page.getByTitle('Gerar Projeção de Prova').locator('xpath=following-sibling::button[1]').click()

  await recusarCorrigirESalvar(page)
})
