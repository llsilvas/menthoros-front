import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Análise da IA para o atleta — gate da change `analise-ia-treino-atleta`.
 *
 * O que só aqui se prova: a agenda sinaliza "Análise pronta" a partir do flag do contrato; o
 * drawer do treino concluído mostra chip + card com os quatro blocos vindos do endpoint do
 * atleta; PENDING mostra "Analisando…"; 204 não deixa card nem promessa; e o registro manual
 * com RPE termina no card em PENDING no lugar da frase fixa.
 */

const PLAN_URL = '/#/athlete/plan'
const LOG_URL = '/#/athlete/training/log'

const ME = { id: 'user-uuid', atletaId: 'atleta-uuid', nome: 'Marina Teste', email: 'marina@teste.com', lgpdConsentGranted: true, onboardingConcluido: true }

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const ANALISE_COMPLETA = {
  status: 'COMPLETED',
  analyzedAt: '2026-08-30T12:00:00Z',
  reconhecimento: 'Você segurou o ritmo nos dois blocos de tempo.',
  comoFoi: 'Saiu como planejado: 58 min contra 61 previstos.',
  esforco: 'Um 7 num treino previsto como 6 — pesou um pouco mais que o esperado.',
  proximoTreino: 'Capriche no sono hoje e vale comentar com seu coach como você acorda amanhã.',
  executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 },
  planejado: { duracaoMin: 61, distanciaKm: 11.0, rpeEsperado: 6 },
  veredito: 'DENTRO_DO_PLANO',
}

/** Semana corrente (segunda→domingo) no fuso do runner, em ISO local. */
function semanaCorrente() {
  const hoje = new Date()
  const dow = (hoje.getDay() + 6) % 7 // 0 = segunda
  const seg = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dow)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const dia = (i: number) => iso(new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + i))
  return { inicio: dia(0), fim: dia(6), dia, hojeIdx: dow }
}

async function mockarBase(page: Page) {
  await page.route('**/api/**', (route) => {
    const url = route.request().url()
    const objeto = /\/me\/home|\/me\/readiness|\/onboarding|\/calibracao|intervals-icu|\/checkins\//.test(url)
    route.fulfill({ status: 200, contentType: 'application/json', body: objeto ? '{}' : '[]' })
  })
  await page.route('**/api/v1/users/me**', (route) => route.fulfill(json(ME)))
}

async function mockarPlanoComConcluido(page: Page, rpe: number | undefined = 7) {
  const s = semanaCorrente()
  // O concluído fica em qualquer dia ≠ hoje para a linha não ganhar o CTA de registrar.
  const idxConcluido = s.hojeIdx === 0 ? 1 : 0
  const plano = {
    id: 'p1', atletaId: 'atleta-uuid', semanaInicio: s.inicio, semanaFim: s.fim,
    volumePlanejadoKm: 42, volumeRealizadoKm: 11.2, volumeAlvoKm: 42, status: 'ATIVO',
    treinosPlanejados: [
      {
        tipoTreino: 'CONTINUO', distanciaKm: 11, dataTreino: s.dia(idxConcluido), descricao: 'Dois blocos de tempo',
        duracaoMin: '01:01:00', statusTreino: 'REALIZADO', diaSemana: 'X',
        treinoRealizadoId: 'tr1', percepcaoEsforcoRealizado: rpe, analiseAtletaDisponivel: true,
        etapas: [
          { ordem: 1, tipoEtapa: 'AQUECIMENTO', duracaoMin: 15, descricaoEtapa: 'Trote' },
          { ordem: 2, tipoEtapa: 'ESFORCO', duracaoMin: 15 },
        ],
      },
    ],
  }
  await page.route('**/api/v1/planos/atleta-uuid**', (route) => route.fulfill(json(plano)))
}

test.use({ viewport: { width: 390, height: 844 } })

test.describe('Atleta — análise do treino no Plano', () => {
  test.beforeEach(async ({ page }) => {
    await autenticarComPkce(page, { roles: ['ATLETA'] })
    await mockarBase(page)
    await mockarPlanoComConcluido(page)
  })

  test('agenda sinaliza "Análise pronta"; drawer mostra chip e os quatro blocos', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) => route.fulfill(json(ANALISE_COMPLETA)))
    await page.goto(PLAN_URL)

    const linha = page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' })
    await expect(linha).toHaveCount(1)

    await linha.getByRole('button').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Concluído')).toBeVisible()
    await expect(dialog.getByText('RPE 7/10 · Difícil')).toBeVisible()

    await expect(dialog.getByTestId('workout-verdict-chip')).toContainText('Dentro do plano')

    const card = dialog.getByTestId('workout-analysis-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('58 min · 11,2 km · RPE 7/10')
    await expect(card).toContainText('plano 61 min')
    await expect(card).toContainText('Você segurou o ritmo nos dois blocos de tempo.')
    await expect(card).toContainText('Não substitui o feedback do seu treinador.')

    // Fechado, só o resumo (reconhecimento) aparece — comoFoi/proximoTreino/esforco ficam
    // atrás do toque, para o card caber em poucas linhas.
    await expect(card).not.toContainText('Saiu como planejado: 58 min contra 61 previstos.')
    await expect(card).not.toContainText('Capriche no sono hoje')
    await expect(card).not.toContainText('pesou um pouco mais que o esperado')
    const toggle = card.getByRole('button', { name: /ver (análise completa|menos)/i })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(card).toContainText('Saiu como planejado: 58 min contra 61 previstos.')
    await expect(card).toContainText('Capriche no sono hoje')
    await expect(card).toContainText('pesou um pouco mais que o esperado')

    // Nada do vocabulário do coach vaza para o atleta.
    await expect(dialog.getByText(/TSB|CTL|ATL|score/i)).toHaveCount(0)
  })

  test('análise em andamento: card em "Analisando…" com os números e o chip de veredito já presente', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) =>
      route.fulfill(json({
        status: 'PENDING',
        executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 },
        planejado: { duracaoMin: 61, distanciaKm: 11.0, rpeEsperado: 6 },
        veredito: 'DENTRO_DO_PLANO',
      })))
    await page.goto(PLAN_URL)

    await page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' }).getByRole('button').click()
    const dialog = page.getByRole('dialog')
    const card = dialog.getByTestId('workout-analysis-card')
    await expect(card).toContainText('Analisando o seu treino…')
    await expect(card).toContainText('58 min · 11,2 km · RPE 7/10')
    await expect(card.getByTestId('ai-highlight')).toHaveCount(0)

    // Critério de aceite 6/7: o veredito é determinístico — já aparece em PENDING, antes do
    // texto da IA chegar.
    const chip = dialog.getByTestId('workout-verdict-chip')
    await expect(chip).toBeVisible()
    await expect(chip).toContainText('Dentro do plano')
  })

  // add-reopened-plan-derived-views, D3 (N7l): prescrição em revisão não chega ao atleta como comparação.
  const EM_REVISAO = { executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 }, prescricaoEmRevisao: true }
  const AVISO = 'Seu coach está ajustando este treino. A comparação com o plano volta quando ele aprovar.'

  for (const status of ['PENDING', 'COMPLETED'] as const) {
    test(`análise ${status} de treino em revisão: aviso e sem comparação nem veredito`, async ({ page }) => {
      const corpo = status === 'COMPLETED'
        ? { ...EM_REVISAO, status, analyzedAt: ANALISE_COMPLETA.analyzedAt, reconhecimento: ANALISE_COMPLETA.reconhecimento }
        : { ...EM_REVISAO, status }
      await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) => route.fulfill(json(corpo)))
      await page.goto(PLAN_URL)

      await page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' }).getByRole('button').click()
      const dialog = page.getByRole('dialog')
      const card = dialog.getByTestId('workout-analysis-card')
      await expect(card.getByTestId('prescricao-em-revisao')).toHaveText(AVISO)
      await expect(card).toContainText('58 min · 11,2 km · RPE 7/10')
      await expect(card).not.toContainText('plano 61 min')
      await expect(dialog.getByTestId('workout-verdict-chip')).toHaveCount(0)
    })
  }

  test('depois da aprovação a comparação volta e o aviso some', async ({ page }) => {
    let aprovado = false
    await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) =>
      route.fulfill(json(aprovado ? ANALISE_COMPLETA : { ...EM_REVISAO, status: 'COMPLETED', reconhecimento: ANALISE_COMPLETA.reconhecimento })))
    await page.goto(PLAN_URL)
    const abrir = () => page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' }).getByRole('button').click()

    await abrir()
    await expect(page.getByRole('dialog').getByTestId('prescricao-em-revisao')).toBeVisible()
    await page.keyboard.press('Escape')

    aprovado = true
    await page.reload()
    await abrir()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByTestId('prescricao-em-revisao')).toHaveCount(0)
    await expect(dialog.getByTestId('workout-analysis-card')).toContainText('plano 61 min')
    await expect(dialog.getByTestId('workout-verdict-chip')).toContainText('Dentro do plano')
  })

  test('sem análise (204): drawer sem card e sem promessa', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) =>
      route.fulfill({ status: 204, body: '' }))
    await page.goto(PLAN_URL)

    // Pela linha do treino (não .first()): o índice do concluído muda com o dia da semana —
    // no CI de segunda-feira a primeira linha era "hoje" sem treino e o clique estourava timeout.
    const linha = page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' })
    await linha.getByRole('button').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Concluído')).toBeVisible()
    await expect(dialog.getByTestId('workout-analysis-card')).toHaveCount(0)
    await expect(dialog.getByText('Dois blocos de tempo')).toBeVisible()
  })
})

// fix-analysis-block-reason, 3.9: os estados públicos (Q3) e o "Como foi?" aberto do drawer (A11, 3.6).
test.describe('Atleta — estado da análise sem análise pronta', () => {
  test.beforeEach(async ({ page }) => {
    await autenticarComPkce(page, { roles: ['ATLETA'] })
    await mockarBase(page)
    await mockarPlanoComConcluido(page, undefined)
  })

  const abrirDrawer = (page: Page) =>
    page.locator('[data-testid="week-agenda-row"]', { hasText: 'Análise pronta' }).getByRole('button').click()

  test('sem RPE: "aguardando relato" → "Como foi?" → reconsulta com o mesmo id → "em análise" → card pronto', async ({ page }) => {
    const respostas = [
      { estado: 'AGUARDANDO_RELATO', executado: { duracaoMin: 58, distanciaKm: 11.2 } },
      { status: 'PENDING', executado: { duracaoMin: 58, distanciaKm: 11.2, rpe: 7 } },
      ANALISE_COMPLETA,
    ]
    const consultas: string[] = []
    await page.route('**/api/v1/atletas/me/realizados/*/analise**', (route) => {
      consultas.push(new URL(route.request().url()).pathname)
      route.fulfill(json(respostas[Math.min(consultas.length - 1, respostas.length - 1)]))
    })
    const feedbacks: unknown[] = []
    await page.route('**/api/v1/atletas/me/realizados/tr1/feedback', (route) => {
      feedbacks.push(route.request().postDataJSON())
      route.fulfill(json({ id: 'tr1', percepcaoEsforco: 7 }))
    })
    await page.goto(PLAN_URL)

    await abrirDrawer(page)
    const dialog = page.getByRole('dialog')
    const card = dialog.getByTestId('workout-analysis-card')
    await expect(card).toContainText('Aguardando seu relato')
    await expect(card).not.toContainText(/bloquead|falha|avisado/i)

    await expect(dialog.getByText('Como foi?')).toBeVisible()
    await dialog.getByRole('radio', { name: '7' }).click()
    await dialog.getByRole('button', { name: 'Enviar' }).click()

    await expect(card).toContainText('Analisando o seu treino…')
    await expect(dialog.getByText('Como foi?')).toHaveCount(0)
    expect(feedbacks).toEqual([expect.objectContaining({ percepcaoEsforco: 7 })])
    expect(consultas).toEqual(['/api/v1/atletas/me/realizados/tr1/analise', '/api/v1/atletas/me/realizados/tr1/analise'])

    // Reabrir o drawer relê a análise: já pronta.
    await dialog.getByRole('button', { name: 'Fechar' }).click()
    await expect(dialog).toHaveCount(0)
    await abrirDrawer(page)
    await expect(page.getByRole('dialog').getByTestId('workout-analysis-card')).toContainText('Você segurou o ritmo nos dois blocos de tempo.')
  })

  test('sem análise: card "sem análise", sem "Como foi?" e sem motivo interno', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/realizados/tr1/analise**', (route) =>
      route.fulfill(json({ estado: 'SEM_ANALISE', executado: { duracaoMin: 58, distanciaKm: 11.2 } })))
    await page.goto(PLAN_URL)

    await abrirDrawer(page)
    const dialog = page.getByRole('dialog')
    const card = dialog.getByTestId('workout-analysis-card')
    await expect(card).toContainText('Sem análise para este treino.')
    await expect(card).not.toContainText(/bloquead|falha|avisado|PRESCRICAO_CLASSIFICADOR/i)
    await expect(dialog.getByText('Como foi?')).toHaveCount(0)
  })
})

test.describe('Atleta — registro manual termina no card em PENDING', () => {
  test.beforeEach(async ({ page }) => {
    await autenticarComPkce(page, { roles: ['ATLETA'] })
    await mockarBase(page)
  })

  test('registrar com RPE mostra "Analisando…" no lugar da frase fixa', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/treinos', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      route.fulfill(json({
        id: 'tr-novo', dataTreino: '2026-08-30', tipoTreino: 'CONTINUO', duracaoMin: '00:50:00',
        distanciaKm: 10, percepcaoEsforco: 6, tssCalculado: 55,
        fonteDados: { value: 'MANUAL', label: 'Manual' }, status: { value: 'CONCLUIDO', label: 'Concluído' },
      }))
    })
    await page.route('**/api/v1/atletas/me/realizados/tr-novo/analise**', (route) =>
      route.fulfill(json({ status: 'PENDING', executado: { duracaoMin: 50, distanciaKm: 10, rpe: 6 } })))

    await page.goto(LOG_URL)
    await page.getByRole('radio', { name: 'Corrida contínua' }).click()
    await page.getByLabel('Duração (minutos)').fill('50')
    await page.getByRole('button', { name: /registrar treino/i }).click()

    const card = page.getByTestId('workout-analysis-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Analisando o seu treino…')
    await expect(card).toContainText('pode fechar, fica guardado aqui')
    await expect(page.getByText('Bom treino! Mantenha a consistência.')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /voltar para home/i })).toBeVisible()
  })
})
