export const ROUTES = {
    // `/` é a landing pública (marketing). A home autenticada legada vive em `/inicio`.
    HOME: '/',
    INICIO: '/inicio',
    ATLETAS: '/atletas',
    PLANOS: '/planos',
    TREINOS: '/treinos',
    RECONCILIACAO: '/reconciliacao',
    LOGIN: '/auth/login',
    REGISTRO: '/auth/registro',
    WAITLIST: '/waitlist',
    CADASTRO: '/cadastro',
    PRIVACIDADE: '/privacidade',
    TERMOS: '/termos',

    // Coach shell (standardize-coach-shell-ux)
    COACH_INBOX:    '/coach/inbox',
    COACH_SETTINGS: '/coach/settings',
    COACH_SETTINGS_ASSESSORIA: '/coach/settings/assessoria',
    COACH_ATHLETES: '/coach/athletes',
    COACH_CALENDAR: '/coach/calendar',
    COACH_INSIGHTS: '/coach/insights',
    COACH_PLAN_REVIEW: '/coach/planos/revisao',

    // Athlete shell (refine-athlete-shell-ux)
    ATHLETE_HOME:         '/athlete/home',
    ATHLETE_PLAN:         '/athlete/plan',
    ATHLETE_PROGRESS:     '/athlete/progress',
    ATHLETE_COACH:        '/athlete/coach',
    ATHLETE_PROFILE:      '/athlete/profile',
    ATHLETE_TRAINING_LOG: '/athlete/training/log',
    ATHLETE_ONBOARDING:   '/athlete/onboarding',
    ATHLETE_WORKOUT_TODAY: '/athlete/workout/today',
    // Provas do atleta (atleta-cadastra-prova) — sem item no menu; a entrada é a faixa do Plano
    ATHLETE_RACES:        '/athlete/races',
    ATHLETE_RACE_NEW:     '/athlete/races/new',
    // Reporte de dor ou lesão (add-injury-clearance-flow) — fora da barra; a Home é a aba ativa
    ATHLETE_INJURY_NEW:   '/athlete/lesao/nova',
} as const;

/** Rota de edição de uma prova do atleta. */
export function athleteRaceEditRoute(provaId: string): string {
    return `${ROUTES.ATHLETE_RACES}/${provaId}/edit`;
}

/** Tela de compartilhar um treino realizado (athlete-share-cards, D1). */
export function athleteShareWorkoutRoute(treinoRealizadoId: string): string {
    return `/athlete/share/${treinoRealizadoId}`;
}

export type CoachRoute =
    | '/coach/inbox'
    | '/coach/settings'
    | '/coach/athletes'
    | '/coach/calendar'
    | '/coach/insights'
    | '/coach/planos/revisao';

export type AthleteRoute =
    | '/athlete/home'
    | '/athlete/plan'
    | '/athlete/progress'
    | '/athlete/coach'
    | '/athlete/profile'
    | '/athlete/training/log'
    | '/athlete/onboarding'
    | '/athlete/workout/today'
    | '/athlete/races'
    | '/athlete/races/new'
    | '/athlete/lesao/nova';
