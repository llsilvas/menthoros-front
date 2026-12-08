import { test, expect, type Page } from '@playwright/test'
import { ISSUER } from '../../fixtures/idp'
import { aguardarFluxoEstavel, autenticarComPkce } from '../../fixtures/pkceAuth'
import { ORIGEM_DUAS_BUILDS, subirServidorDuasBuilds } from '../../fixtures/servidorDuasBuilds'

/**
 * Atualização do PWA com duas builds reais (add-pwa-update-notice).
 *
 * A versão de cada aba é lida **na aba**, em `data-build`: é a única prova de qual bundle ela
 * executa. "Sessão ativa" quer dizer três coisas observáveis: a mesma rota autenticada, um dado
 * mockado da API na tela e nenhum pedido **interativo** ao IdP. O token vive em memória, então todo
 * reload refaz o login silencioso (`prompt=none`) — isso é o esperado, não perda de sessão.
 *
 * As rotas são registradas por `page.route`, em cada aba, para os contadores ficarem por aba.
 *
 * Serial: um servidor, uma porta.
 */
test.describe.configure({ mode: 'serial' })

declare global {
  interface Window {
    marcaE2e?: string
  }
}

const ROSTER_URL = `${ORIGEM_DUAS_BUILDS}/#/coach/athletes`
const INBOX_URL = `${ORIGEM_DUAS_BUILDS}/#/coach/inbox`
const ATLETA = 'Bruno Dias'
const MARCA = 'posta-antes-da-atualizacao'

type Contadores = { loginInterativo: number; roster: number }

let servidor: Awaited<ReturnType<typeof subirServidorDuasBuilds>>

test.beforeAll(async () => {
  servidor = await subirServidorDuasBuilds()
})
test.afterAll(async () => {
  await servidor.fechar()
})
test.beforeEach(() => {
  servidor.servir('A')
})

/** IdP falso e shell do treinador nesta aba. Devolve os contadores dela. */
async function preparar(page: Page): Promise<Contadores> {
  const n: Contadores = { loginInterativo: 0, roster: 0 }
  await autenticarComPkce(page, { roles: ['TECNICO'] })
  await page.route(`${ISSUER}/protocol/openid-connect/auth*`, (route) => {
    if (new URL(route.request().url()).searchParams.get('prompt') !== 'none') n.loginInterativo++
    return route.fallback()
  })
  await page.route('**/api/**', (route) => route.fulfill({ json: [] }))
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
  // A Caixa de entrada lê `roster.items`: com o `[]` genérico ela quebraria por causa do mock.
  await page.route('**/api/v1/coach/dashboard*', (route) =>
    route.fulfill({
      json: {
        generatedAt: '2026-08-15T12:00:00Z',
        summary: {
          kpis: { totalAtletas: 0, ativos: 0, emAtencao: 0, treinosPlanejadosSemana: 0 },
          atletasExibidos: 0,
          itensFilaAtencao: 0,
        },
        roster: { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 },
        attentionQueue: [],
      },
    }),
  )
  await page.route('**/api/v1/coach/atletas', (route) => {
    n.roster++
    return route.fulfill({ json: [{ atletaId: 'atleta-e2e-1', nome: ATLETA, status: 'active', weeklyVolume: 48 }] })
  })
  return n
}

async function esperarSessaoAtiva(page: Page, n: Contadores) {
  await aguardarFluxoEstavel(page)
  await expect(page).toHaveURL(ROSTER_URL)
  await expect(page.getByText(ATLETA).first()).toBeVisible()
  expect(n.loginInterativo, 'pedidos interativos ao IdP').toBe(0)
}

const build = (page: Page) => page.locator('html')
const aviso = (page: Page) => page.getByText('Nova versão disponível')
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome })

/** Aba autenticada no roster, ainda sem service worker no controle. */
async function abrirPrimeiraVisita(page: Page) {
  const n = await preparar(page)
  await page.goto(ROSTER_URL)
  await esperarSessaoAtiva(page, n)
  return n
}

/** Aba autenticada no roster, com o service worker da build servida no controle. */
async function abrirControlada(page: Page) {
  const n = await abrirPrimeiraVisita(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await esperarSessaoAtiva(page, n)
  return n
}

/** Troca a build servida e faz a aba reconsultar o `sw.js`, como a checagem periódica faria. */
async function publicarB(page: Page) {
  servidor.servir('B')
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())!.update()
  })
}

test.describe('PWA — atualização entre duas builds', () => {
  test('harness: duas abas autenticadas sob o service worker leem a build A e a API mockada', async ({ context }) => {
    for (const nome of ['A', 'B']) {
      const page = await context.newPage()
      const n = await abrirControlada(page)
      await expect(build(page), `aba ${nome}`).toHaveAttribute('data-build', 'A')
      // Uma busca por carga: a do reload passou pelo `page.route` com o service worker no controle.
      expect(n.roster, `aba ${nome}: buscas do roster`).toBe(2)
    }
  })

  test('duas abas: Atualizar numa não recarrega a outra, que atualiza pelo próprio clique', async ({ context }) => {
    const abaA = await context.newPage()
    const nA = await abrirControlada(abaA)
    const abaB = await context.newPage()
    const nB = await abrirControlada(abaB)
    // Recarregar sem deploy não é versão nova.
    await expect(aviso(abaA)).toHaveCount(0)
    await expect(aviso(abaB)).toHaveCount(0)

    await publicarB(abaA)
    await expect(aviso(abaA)).toBeVisible()
    await expect(aviso(abaB)).toBeVisible()

    const busca = abaB.getByPlaceholder('Buscar atleta...')
    await busca.fill('Bru')
    await abaB.evaluate((marca) => {
      window.marcaE2e = marca
    }, MARCA)
    await botao(abaB, 'Agora não').click()

    await botao(abaA, 'Atualizar').click()
    await expect(build(abaA)).toHaveAttribute('data-build', 'B')
    await esperarSessaoAtiva(abaA, nA)

    // Contexto destruído por navegação conta como marca perdida.
    const marcaEmB = await abaB.evaluate(() => window.marcaE2e).catch(() => undefined)
    expect(marcaEmB, 'a aba B não navegou').toBe(MARCA)
    await expect(busca).toHaveValue('Bru')
    await expect(build(abaB)).toHaveAttribute('data-build', 'A')
    await expect(aviso(abaB)).toBeVisible()

    await botao(abaB, 'Atualizar').click()
    await expect(build(abaB)).toHaveAttribute('data-build', 'B')
    await esperarSessaoAtiva(abaB, nB)
  })

  test('primeira visita: instalar não avisa; depois do deploy, Atualizar carrega a build nova', async ({ page }) => {
    const n = await abrirPrimeiraVisita(page)
    // Pré-condição: se o login silencioso perder a corrida para a ativação, a falha é aqui.
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull()
    await page.evaluate(async () => {
      const ativo = (await navigator.serviceWorker.ready).active!
      if (ativo.state !== 'activated') {
        await new Promise((ok) => ativo.addEventListener('statechange', ok))
      }
    })
    await expect(aviso(page)).toHaveCount(0)

    await publicarB(page)
    await expect(aviso(page)).toBeVisible()

    await botao(page, 'Atualizar').click()
    await expect(build(page), '`data-build` é `B`').toHaveAttribute('data-build', 'B')
    await esperarSessaoAtiva(page, n)
  })

  test('callback OIDC: a outra aba atualiza durante a troca do code e o login termina sem reload', async ({ context }) => {
    const abaA = await context.newPage()
    const nA = await abrirControlada(abaA)
    const abaB = await context.newPage()
    const nB = await abrirControlada(abaB)

    let liberar!: () => void
    const retida = new Promise<void>((ok) => (liberar = ok))
    let avisarPedido!: () => void
    const pedida = new Promise<void>((ok) => (avisarPedido = ok))
    await abaB.route(`${ISSUER}/protocol/openid-connect/token`, async (route) => {
      avisarPedido()
      await retida
      return route.fallback()
    })
    await abaB.reload()
    await pedida
    const urlDoCallback = abaB.url()
    expect(urlDoCallback).toContain('code=codigo-de-teste')
    await abaB.evaluate((marca) => {
      window.marcaE2e = marca
    }, MARCA)

    await publicarB(abaA)
    await botao(abaA, 'Atualizar').click()
    await expect(build(abaA)).toHaveAttribute('data-build', 'B')
    await esperarSessaoAtiva(abaA, nA)

    // Guarda do critério 11a: na rota do callback não existe controle que recarregue a página.
    await expect(aviso(abaB)).toHaveCount(0)
    await expect(botao(abaB, 'Recarregar a página')).toHaveCount(0)
    expect(abaB.url()).toBe(urlDoCallback)

    liberar()
    await esperarSessaoAtiva(abaB, nB)
    expect(await abaB.evaluate(() => window.marcaE2e), 'a aba B não recarregou').toBe(MARCA)
    await expect(build(abaB)).toHaveAttribute('data-build', 'A')
  })

  test('chunk antigo: a aba desatualizada cai na tela de erro e se recupera por Recarregar a página', async ({ context }) => {
    const abaA = await context.newPage()
    await abrirControlada(abaA)
    const abaB = await context.newPage()
    const nB = await abrirControlada(abaB)

    await publicarB(abaA)
    await botao(abaA, 'Atualizar').click()
    await expect(build(abaA)).toHaveAttribute('data-build', 'B')

    // Navegação dentro do app: o chunk da Caixa de entrada da build A não existe mais.
    await abaB.evaluate(() => {
      window.location.hash = '#/coach/inbox'
    })
    const recarregar = botao(abaB, 'Recarregar a página')
    await expect(recarregar).toBeVisible()
    await expect(build(abaB)).toHaveAttribute('data-build', 'A')

    await recarregar.click()
    await expect(build(abaB)).toHaveAttribute('data-build', 'B')
    await aguardarFluxoEstavel(abaB)
    await expect(abaB).toHaveURL(INBOX_URL)
    await expect(abaB.getByTestId('inbox-lista-contagem')).toBeVisible()
    await expect(recarregar).toHaveCount(0)
    expect(nB.loginInterativo, 'pedidos interativos ao IdP').toBe(0)
  })
})
