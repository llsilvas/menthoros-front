import { test, expect, type Page } from '@playwright/test'
import { autenticarComPkce } from '../../fixtures/pkceAuth'

/**
 * Ciclo do treino do atleta — partes A (modo treino) e B (pós-treino) da change
 * `athlete-training-loop`.
 *
 * O que só aqui se prova: perfil + três etapas + "Concluí o treino" cabem sem scroll em
 * 390×844 (CA2); o botão conclui no backend e oferece o relato na mesma tela, e "Fiz só uma
 * parte" declara o parcial (fix-athlete-partial-execution, A1, A3, A9); "Não vou
 * conseguir hoje" marca o dia PERDIDO e isso aparece no Plano (CA4); o hero da Home mostra
 * "Como foi?" para um realizado sem feedback, o envio grava e o hero passa a mostrar o resumo
 * (CA5); o coach vê o feedback no drilldown (CA6).
 */

const URL = '/#/athlete/workout/today'
const ME = { id: 'user-uuid', atletaId: 'atleta-uuid', nome: 'Marina Teste', email: 'marina@teste.com', lgpdConsentGranted: true, onboardingConcluido: true }
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

function hojeIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const TREINO_HOJE = {
  hoje: hojeIso(),
  id: 'treino-1',
  tipoTreino: 'INTERVALADO',
  descricao: '6 × 800 m',
  duracaoMin: 50,
  zonaAlvo: 'Z4',
  statusTreino: 'PENDENTE',
  etapas: [
    { ordem: 1, tipoEtapa: 'AQUECIMENTO', descricao: 'Trote', duracaoMin: 10, alvoPrimario: 'NENHUM' },
    { ordem: 2, tipoEtapa: 'INTERVALADO', descricao: 'Tiro', duracaoMin: 4, alvoPrimario: 'FC', fcAlvoMin: 158, fcAlvoMax: 165, blocoId: 'b1', blocoRepeticoes: 2 },
    { ordem: 3, tipoEtapa: 'RECUPERACAO', descricao: 'Trote leve', duracaoMin: 2, alvoPrimario: 'NENHUM', blocoId: 'b1', blocoRepeticoes: 2 },
  ],
}

async function mockarBase(page: Page) {
  // Coringa por último-registrado-primeiro-avaliado: endpoints de objeto (home, readiness,
  // calibração) recebem `{}`; o resto — sobretudo listas como `/me/treinos` do formulário
  // manual — recebe `[]`, senão um `.map` num objeto derruba a página silenciosamente.
  await page.route('**/api/**', (route) => {
    const url = route.request().url()
    const objeto = /\/me\/home|\/me\/readiness|\/onboarding|\/calibracao|intervals-icu|\/checkins\//.test(url)
    route.fulfill({ status: 200, contentType: 'application/json', body: objeto ? '{}' : '[]' })
  })
  await page.route('**/api/v1/users/me**', (route) => route.fulfill(json(ME)))
  // `[]` do coringa viraria uma temporada inválida no card; sem temporada = 204.
  await page.route('**/api/v1/atletas/me/season-plan', (route) => route.fulfill({ status: 204, body: '' }))
  // A Home consulta a análise do realizado de hoje mesmo sem feedback (fix-analysis-block-reason, D2.2);
  // o `[]` do coringa não é resposta possível do endpoint (204 ou objeto).
  await page.route('**/api/v1/atletas/me/realizados/*/analise', (route) => route.fulfill({ status: 204, body: '' }))
}

test.use({ viewport: { width: 390, height: 844 } })

test.describe('Atleta — Ciclo do treino (modo treino)', () => {
  test.beforeEach(async ({ page }) => {
    await autenticarComPkce(page, { roles: ['ATLETA'] })
    await mockarBase(page)
  })

  test('perfil, três etapas e "Concluí o treino" cabem sem scroll; concluir grava e oferece o relato', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/treinos/hoje', (route) => route.fulfill(json(TREINO_HOJE)))
    await page.goto(URL)

    await expect(page.getByTestId('workout-profile')).toBeVisible()
    const etapas = page.getByTestId('workout-today-etapa')
    await expect(etapas).toHaveCount(3)
    const acoes = page.getByTestId('workout-today-actions')
    const concluir = page.getByRole('button', { name: /concluí o treino/i })
    await expect(concluir).toBeVisible()

    // Sem scroll: as ações cabem dentro da viewport de 844px (CA2).
    const box = await acoes.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.y + box!.height).toBeLessThanOrEqual(844)

    let corpoRelato: unknown = null
    await page.route('**/api/v1/atletas/me/treinos/hoje/concluir', (route) =>
      route.fulfill(json({ ...TREINO_HOJE, statusTreino: 'REALIZADO', treinoRealizadoId: 'r1' })))
    await page.route('**/api/v1/atletas/me/realizados/r1/feedback', (route) => {
      corpoRelato = route.request().postDataJSON()
      return route.fulfill(json({ id: 'r1', percepcaoEsforco: 7 }))
    })

    await concluir.click()
    // Conclui no backend e fica na tela: nada de registro manual (A1).
    await expect(page).toHaveURL(/#\/athlete\/workout\/today/)
    await expect(page.getByText(/como foi\?/i)).toBeVisible()

    await page.getByRole('radiogroup', { name: /percepção de esforço/i }).getByRole('radio', { name: '7' }).click()
    await page.getByRole('radiogroup', { name: /^dor$/i }).getByRole('radio', { name: '2' }).click()
    await page.getByRole('button', { name: /^enviar$/i }).click()

    await expect(page.getByText(/treino concluído/i)).toBeVisible()
    expect(corpoRelato).toEqual({ percepcaoEsforco: 7, nivelDor: 2 })
  })

  test('"Fiz só uma parte": um toque na contagem de etapas grava o parcial e a tela mostra o estado (A3)', async ({ page }) => {
    let corpoParcial: unknown = null
    await page.route('**/api/v1/atletas/me/treinos/hoje/parcial', (route) => {
      corpoParcial = route.request().postDataJSON()
      return route.fulfill(json({ ...TREINO_HOJE, statusTreino: 'PARCIAL', fracaoExecucao: 0.667 }))
    })
    await page.route('**/api/v1/atletas/me/treinos/hoje', (route) => route.fulfill(json(TREINO_HOJE)))
    await page.goto(URL)

    await page.getByRole('button', { name: /fiz só uma parte/i }).click()
    await page.getByRole('button', { name: '2 de 3' }).click()

    await expect(page.getByText(/feito em parte/i)).toBeVisible()
    expect(corpoParcial).toEqual({ etapasConcluidas: 2 })
    await expect(page.getByText(/67% do treino/)).toBeVisible()
    await expect(page.getByRole('button', { name: /concluí o treino/i })).toHaveCount(0)
  })

  test('proposta de parcial pelo relógio: confirmar leva a "Feito em parte"', async ({ page }) => {
    let corpo: unknown = null
    await page.route('**/api/v1/atletas/me/treinos/hoje/partial-proposal/shown', (route) => route.fulfill(json(TREINO_HOJE)))
    await page.route('**/api/v1/atletas/me/treinos/hoje/partial-proposal/confirm', (route) => {
      corpo = route.request().postDataJSON()
      return route.fulfill(json({ ...TREINO_HOJE, statusTreino: 'PARCIAL', fracaoExecucao: 0.6 }))
    })
    await page.route('**/api/v1/atletas/me/treinos/hoje', (route) =>
      route.fulfill(json({ ...TREINO_HOJE, partialProposal: { activityId: 'a1', fraction: 0.6, doneDurationMin: 30 } })))
    await page.goto(URL)

    await expect(page.getByText('Seu relógio registrou 30 de 50 min (60%)')).toBeVisible()
    await page.getByRole('button', { name: /^confirmar$/i }).click()

    await expect(page.getByText(/feito em parte/i)).toBeVisible()
    expect(corpo).toEqual({ plannedWorkoutId: 'treino-1', activityId: 'a1', fraction: 0.6 })
  })

  test('conclusão recusada mostra a mensagem do backend', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/treinos/hoje/concluir', (route) =>
      route.fulfill(json({ status: 422, error: 'Unprocessable Entity', message: 'Treino marcado como não feito' }, 422)))
    await page.route('**/api/v1/atletas/me/treinos/hoje', (route) => route.fulfill(json(TREINO_HOJE)))
    await page.goto(URL)

    await page.getByRole('button', { name: /concluí o treino/i }).click()
    await expect(page.getByText('Treino marcado como não feito')).toBeVisible()
  })

  test('"Não vou conseguir hoje" marca o dia como pulado — aparece no Plano no mesmo dia', async ({ page }) => {
    await page.route('**/api/v1/atletas/me/treinos/hoje/pular', (route) =>
      route.fulfill(json({ ...TREINO_HOJE, statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: `${TREINO_HOJE.hoje}T19:00:00` })))
    let pulado = false
    await page.route('**/api/v1/atletas/me/treinos/hoje', (route) =>
      route.fulfill(json(pulado ? { ...TREINO_HOJE, statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: `${TREINO_HOJE.hoje}T19:00:00` } : TREINO_HOJE)))
    await page.goto(URL)

    await page.getByRole('button', { name: /não vou conseguir hoje/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('radio', { name: /^dor$/i }).click()
    pulado = true
    await page.getByRole('button', { name: /confirmar/i }).click()

    await expect(page.getByText(/hoje você pulou/i)).toBeVisible()
    await expect(page.getByText(/dor/i)).toBeVisible()

    // O Plano, consultado no mesmo dia, também mostra o pulo. Desde fix-weekly-close-jump-reason o
    // "pulado" exige o carimbo `puladoEm`, que o backend grava em todo pulo; PERDIDO sem ele é "sem registro".
    const plano = {
      id: 'p1', atletaId: 'atleta-uuid', semanaInicio: TREINO_HOJE.hoje, semanaFim: TREINO_HOJE.hoje,
      volumePlanejadoKm: 8, volumeRealizadoKm: 0, volumeAlvoKm: 8, status: 'ATIVO', objetivoSemanal: 'Semana de base',
      treinosPlanejados: [
        { tipoTreino: 'INTERVALADO', distanciaKm: 8, dataTreino: TREINO_HOJE.hoje, descricao: '6 × 800 m',
          duracaoMin: '00:50:00', statusTreino: 'PERDIDO', motivoPulo: 'DOR', puladoEm: `${TREINO_HOJE.hoje}T19:00:00`, diaSemana: 'X' },
      ],
    }
    await page.route('**/api/v1/planos/atleta-uuid**', (route) => route.fulfill(json(plano)))
    await page.goto('/#/athlete/plan')
    const hoje = page.locator('[data-testid="week-agenda-row"][data-today="true"]')
    await expect(hoje).toHaveAttribute('data-status', 'pulado')
  })
})

test.describe('Atleta — pós-treino ("Como foi?")', () => {
  test.beforeEach(async ({ page }) => {
    await autenticarComPkce(page, { roles: ['ATLETA'] })
    await mockarBase(page)
  })

  test('realizado sem feedback: hero mostra "Como foi?"; enviar grava e o hero passa a mostrar o resumo', async ({ page }) => {
    let respondido = false
    await page.route('**/api/v1/atletas/me/home', (route) =>
      route.fulfill(json({
        hoje: TREINO_HOJE.hoje,
        realizadoHoje: respondido
          ? { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40, percepcaoEsforco: 6, feedbackRegistradoEm: `${TREINO_HOJE.hoje}T19:00:00` }
          : { id: 'r1', fonteDados: 'INTERVALS_ICU', tipoTreino: 'FACIL', duracaoMin: 40 },
        metricasChave: {},
      })))
    await page.route('**/api/v1/atletas/me/realizados/r1/feedback', (route) => {
      respondido = true
      return route.fulfill(json({ id: 'r1', percepcaoEsforco: 6 }))
    })

    await page.goto('/#/athlete/home')

    await expect(page.getByText(/como foi\?/i)).toBeVisible()
    expect(await page.getByRole('button', { name: /registrar treino/i }).count()).toBe(0)

    await page.getByRole('radio', { name: '6' }).click()
    await page.getByRole('button', { name: /^enviar$/i }).click()

    await expect(page.getByText(/treino feito/i)).toBeVisible()
    await expect(page.getByText(/6\/10/)).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: /percepção de esforço/i })).toHaveCount(0)
  })
})

test.describe('Coach — drilldown vê o feedback do atleta', () => {
  test('seção "Treinos recentes" mostra RPE e sensações quando carimbado', async ({ page }) => {
    // Shell do coach é desktop — o arquivo herda 390×844 (viewport do modo treino do atleta).
    await page.setViewportSize({ width: 1440, height: 900 })
    await autenticarComPkce(page, { roles: ['TECNICO'] })
    await page.route('**/api/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
    // 404, não `{}`: o hook trata `{}` como uma revisão válida e o adapter quebra em
    // parseISO(undefined) — o backend real devolve 404 quando não há revisão da semana.
    await page.route('**/api/v1/coach/atletas/atleta-uuid/revisao-semanal', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await page.route('**/api/v1/users/me**', (route) => route.fulfill(json({
      id: 'coach-1', nome: 'Coach', email: 'coach@test.dev', roles: ['TECNICO'],
      assessoria: { id: 'tenant-uuid', nome: 'Assessoria Teste' }, lgpdConsentGranted: true,
      lgpdCurrentPolicyVersion: '2026-06-30', lgpdCurrentTermsVersion: '2026-06-30',
      lgpdAcceptedPolicyVersion: '2026-06-30', lgpdAcceptedTermsVersion: '2026-06-30',
      onboardingConcluido: true,
    })))
    await page.route('**/api/v1/coach/atletas/atleta-uuid/perfil', (route) => route.fulfill(json({
      atletaId: 'atleta-uuid', nomeAtleta: 'Marina Teste', objetivo: null, proximaProva: null,
      nivelExperiencia: null, pmc: [], aderenciaSemanal: [], planoVigente: null,
      sinaisRecentes: [], sugestoesRecentes: [], recordes: [], geradoEm: new Date().toISOString(), avisos: null,
      realizadosRecentes: [{
        id: 'r1', dataTreino: TREINO_HOJE.hoje, tipoTreino: 'FACIL', fonteDados: 'INTERVALS_ICU',
        duracaoMin: 40, percepcaoEsforco: 6, sensacoes: ['PERNAS_PESADAS'], feedbackAtleta: 'Cansado',
        feedbackRegistradoEm: `${TREINO_HOJE.hoje}T19:00:00`,
      }],
    })))

    await page.goto('/#/coach/athletes/atleta-uuid')

    await expect(page.getByText(/treinos recentes/i)).toBeVisible()
    await expect(page.getByText(/rpe 6/i)).toBeVisible()
    await expect(page.getByText(/pernas pesadas/i)).toBeVisible()
    await expect(page.getByText('Cansado')).toBeVisible()
  })
})
