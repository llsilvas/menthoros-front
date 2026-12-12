import { test, expect, type Page } from '@playwright/test'
import { aguardarFluxoEstavel, autenticarComPkce } from '../../fixtures/pkceAuth'
import { ISSUER } from '../../fixtures/idp'

/**
 * Logout iniciado pelo app — `fix-logout-silent-reauth`.
 *
 * O defeito: ao confirmar "Sair", o estado caía para anônimo antes de o `signoutRedirect` navegar;
 * o guard levava ao login e a `LoginPage` disparava `signinRedirect`. Dois redirects concorrentes —
 * e, se o login vencesse, o `end_session` nunca chegava ao provedor.
 *
 * O logout simulado responde **200 terminal** (a fixture devolve 302 ao app, e a autorização que o
 * bootstrap faria no retorno é legítima — ela embaralharia a janela observada). O que se coleta são
 * as navegações do frame principal entre o clique em confirmar e o documento de logout carregado.
 */

const SETTINGS_URL = '/#/coach/settings'
const LOGOUT = `${ISSUER}/protocol/openid-connect/logout`
const AUTORIZACAO = `${ISSUER}/protocol/openid-connect/auth`

const COACH_ME = {
  id: 'coach-uuid',
  nome: 'Coach Teste',
  email: 'coach@teste.com',
  avatarUrl: null,
  assessoria: { id: 'tenant-uuid', nome: 'Corridas Serra' },
  lgpdConsentGranted: true,
  lgpdCurrentPolicyVersion: '2026-06-30',
  lgpdCurrentTermsVersion: '2026-06-30',
  lgpdConsentedAt: '2026-07-31T19:23:43Z',
  lgpdAcceptedPolicyVersion: '2026-06-30',
  lgpdAcceptedTermsVersion: '2026-06-30',
}

/** Rota registrada por último tem precedência: o genérico primeiro, o `/users/me` por cima. */
async function mockarShell(page: Page) {
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.route('**/api/v1/users/me**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(COACH_ME) }),
  )
}

test('confirmar Sair navega ao end_session sem disparar login concorrente', async ({ page }) => {
  await autenticarComPkce(page, { roles: ['TECNICO'] })
  // Registrada depois da fixture, tem precedência sobre o 302 dela.
  await page.route(`${LOGOUT}*`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>sessao encerrada</body></html>' }),
  )
  await mockarShell(page)

  await page.goto(SETTINGS_URL)
  await expect(page).toHaveURL(/#\/coach\/settings/)
  await aguardarFluxoEstavel(page)

  await page.getByRole('button', { name: 'Sair' }).first().click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toContainText(/sair da conta/i)

  const navegacoes: string[] = []
  page.on('request', (req) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) navegacoes.push(req.url())
  })

  await dialogo.getByRole('button', { name: 'Sair' }).click()

  await expect(page.locator('body')).toHaveText('sessao encerrada')
  expect(page.url().startsWith(LOGOUT)).toBe(true)
  expect(navegacoes.filter((url) => url.startsWith(AUTORIZACAO))).toEqual([])
})
