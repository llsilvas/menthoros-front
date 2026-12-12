import { test, expect, type Page } from '@playwright/test'
import { aguardarFluxoEstavel, autenticarComPkce } from '../../fixtures/pkceAuth'
import { APP_ORIGIN, ISSUER } from '../../fixtures/idp'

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

/**
 * Volta do logout — `fix-logout-redirect-to-login` (GAP-185).
 *
 * O `end_session` simulado faz o que o Keycloak faz: 302 para o `post_logout_redirect_uri` que
 * recebeu. Depois do Sair, a autorização responde uma página terminal no lugar do formulário do
 * provedor. O defeito era voltar à raiz, gastar uma ida `prompt=none` e cair na landing pública.
 */
test('voltar do logout leva ao formulário de login do provedor, sem prompt=none nem landing', async ({ page }) => {
  await autenticarComPkce(page, { roles: ['TECNICO'] })
  await page.route(`${LOGOUT}*`, (route) => {
    const destino = new URL(route.request().url()).searchParams.get('post_logout_redirect_uri')
    return route.fulfill({ status: 302, headers: { location: destino ?? '/' }, body: '' })
  })
  await mockarShell(page)

  await page.goto(SETTINGS_URL)
  await expect(page).toHaveURL(/#\/coach\/settings/)
  await aguardarFluxoEstavel(page)

  // Só agora: o login inicial do teste ainda usa a autorização da fixture.
  await page.route(`${AUTORIZACAO}*`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>formulario do provedor</body></html>' }),
  )

  const navegacoes: string[] = []
  page.on('request', (req) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) navegacoes.push(req.url())
  })
  // O destino do 302 servido pelo `route.fulfill` não emite `request`; o commit do documento, sim.
  const documentos: string[] = []
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) documentos.push(frame.url())
  })

  await page.getByRole('button', { name: 'Sair' }).first().click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toContainText(/sair da conta/i)
  await dialogo.getByRole('button', { name: 'Sair' }).click()

  await expect(page.locator('body')).toHaveText('formulario do provedor')

  const final = new URL(page.url())
  expect(page.url().startsWith(AUTORIZACAO)).toBe(true)
  expect(final.searchParams.get('prompt')).toBeNull()
  expect(documentos.some((url) => new URL(url).searchParams.get('logout') === '1')).toBe(true)
  // A landing é a raiz (`#/` ou sem fragmento); o último documento do app tem de ser o login.
  const doApp = documentos.filter((url) => url.startsWith(APP_ORIGIN))
  expect(doApp.at(-1)).toMatch(/#\/auth\/login$/)
  const autorizacoes = navegacoes.filter((url) => url.startsWith(AUTORIZACAO))
  expect(autorizacoes.filter((url) => new URL(url).searchParams.get('prompt') === 'none')).toEqual([])
})
