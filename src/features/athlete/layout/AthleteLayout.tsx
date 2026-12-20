import { Box } from '@mui/material';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { ThemeProvider } from '@mui/material/styles';
import { athleteTheme } from '../theme/athleteTheme';
import { elevation } from '../../../shared/design-tokens';
import { AthleteBottomNav } from '../../../shared/components/AthleteBottomNav';
import { ErrorBoundary } from '../../../shared/components/ErrorBoundary';
import { ROUTES, type AthleteRoute } from '../../../constants/routes';
import { AthleteShellBanner } from './AthleteShellBanner';

export default function AthleteLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  // As telas de prova não têm item próprio no menu: a entrada é a faixa do Plano, que fica ativo.
  // O reporte de dor sai da Home e volta para ela: Hoje fica ativo.
  const activeRoute = location.pathname.startsWith(ROUTES.ATHLETE_RACES)
    ? ROUTES.ATHLETE_PLAN
    : location.pathname === ROUTES.ATHLETE_INJURY_NEW
      ? ROUTES.ATHLETE_HOME
      : (location.pathname as AthleteRoute);

  function handleNavigate(route: AthleteRoute) {
    navigate(route);
  }

  // Tema ANINHADO: herda do provider de `App.tsx` e aplica a escala de tamanhos do atleta.
  return (
    <ThemeProvider theme={athleteTheme}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100vh',
          bgcolor: elevation.base,
          overflow: 'hidden',
        }}
      >
        <ErrorBoundary>
          <Box sx={{ flex: 1, overflow: 'auto' }}>
            {/* Desktop: as telas são pensadas para o telefone; acima de 900px limitam-se a 640px
                centralizados (athlete-plan-agenda D1) — sem voltar a layouts de largura total. */}
            <Box sx={{ maxWidth: { xs: 'none', md: 640 }, mx: 'auto' }}>
              <Outlet />
            </Box>
          </Box>
        </ErrorBoundary>
        {/* Acima da barra: único lugar visível em toda tela sem disputar com o conteúdo (grill Q9);
            uma mensagem por vez — offline > hint iOS > instalação. */}
        <AthleteShellBanner />
        <AthleteBottomNav
          activeRoute={activeRoute}
          onNavigate={handleNavigate}
          // Ponto de injeção do badge do Coach: a contagem vem de `add-athlete-coach-messaging`
          // (Sprint 28); até lá não há fonte — `0` é o valor honesto, não um mock.
          unreadCoachMessages={0}
        />
      </Box>
    </ThemeProvider>
  );
}
