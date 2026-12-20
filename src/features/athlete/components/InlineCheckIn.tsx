import type { ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  Bedtime as SonoIcon,
  SentimentSatisfiedAlt as HumorIcon,
  Healing as DoresIcon,
  Bolt as EnergiaIcon,
  Spa as EstresseIcon,
} from '@mui/icons-material';
import { elevation } from '../../../shared/design-tokens';
import { radius } from '../../../shared/design-tokens/density';
import { surface, semantic } from '../../../theme/tokens';
import { PainBridge } from './PainBridge';
import { CHECKIN_ITENS, type CheckinItemKey, type NivelInline, type SelecaoInline } from '../adapters/inlineCheckinMapping';

export interface InlineCheckInProps {
  selecao: SelecaoInline;
  pendentes: number;
  salvo: boolean;
  salvando: boolean;
  error: Error | null;
  onSelecionar: (key: CheckinItemKey) => void;
  /** Abre o `QuickCheckInModal` para quem quer os sliders 1–10. */
  onMaisDetalhes: () => void;
  /** Reenvia as cinco respostas que não foram salvas; só aparece quando há o que reenviar. */
  onTentarNovamente?: () => void;
  /** Ponte "Está doendo?": só aparece com Dores em "fortes" (CA29). Ausente, a ponte não existe. */
  onAvisarDor?: () => void;
  /** Bloco acima da grade ("Lesão em acompanhamento"), só com lesão ativa. */
  topo?: ReactNode;
  /** Bloco no fim do card (pedido de volta), só com lesão ativa. */
  rodape?: ReactNode;
  /** Última linha do card, de borda a borda (a entrada "Senti dor ou lesão nova"). */
  linhaFinal?: ReactNode;
}

const ICONES: Record<CheckinItemKey, typeof SonoIcon> = {
  qualidadeSono: SonoIcon, humor: HumorIcon, doresMusculares: DoresIcon, nivelEnergia: EnergiaIcon, estresse: EstresseIcon,
};

// Nível na leitura do atleta: 3 = bom, 2 = médio, 1 = ruim — a cor segue a leitura, não a escala do DTO.
const COR_NIVEL: Record<NivelInline, string> = { 3: semantic.success[500], 2: semantic.warning[500], 1: semantic.danger[500] };

/** Check-in de prontidão em cinco toques, sem modal (design D2). Cada alvo cicla ruim → médio → bom. */
export function InlineCheckIn({ selecao, pendentes, salvo, salvando, error, onSelecionar, onMaisDetalhes, onTentarNovamente, onAvisarDor, topo, rodape, linhaFinal }: InlineCheckInProps) {
  const total = CHECKIN_ITENS.length;
  const feitos = total - pendentes;

  return (
    <Box sx={{ bgcolor: elevation.card, border: `1px solid ${surface[700]}`, borderRadius: radius.lg, p: 2, display: 'flex', flexDirection: 'column', gap: 1.75, overflow: 'hidden' }}>
      {topo}

      <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Typography variant="h6">Como você acordou?</Typography>
        <Typography variant="caption" sx={{ color: surface[500] }}>toque para mudar</Typography>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 0.75 }}>
        {CHECKIN_ITENS.map((item) => {
          const nivel = selecao[item.key];
          const Icone = ICONES[item.key];
          const cor = nivel === null ? surface[600] : COR_NIVEL[nivel];
          return (
            <Box key={item.key} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75 }}>
              <Box
                component="button"
                type="button"
                aria-label={item.label}
                aria-pressed={nivel !== null}
                disabled={salvando}
                onClick={() => onSelecionar(item.key)}
                sx={{
                  width: 48, height: 48, borderRadius: '50%', cursor: 'pointer', p: 0,
                  border: `2px solid ${cor}`,
                  bgcolor: nivel === null ? 'transparent' : alpha(cor, 0.16),
                  color: cor,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'border-color 0.15s ease, background-color 0.15s ease',
                  '&:focus-visible': { outline: `2px solid ${surface[50]}`, outlineOffset: 2 },
                  '&:disabled': { cursor: 'default', opacity: 0.7 },
                }}
              >
                <Icone sx={{ fontSize: 22, color: 'inherit' }} />
              </Box>
              <Typography variant="caption" sx={{ color: surface[300], fontWeight: 500 }}>{item.label}</Typography>
              <Typography variant="caption" sx={{ color: cor, lineHeight: 1 }}>
                {nivel === null ? '—' : item.niveis[nivel - 1]}
              </Typography>
            </Box>
          );
        })}
      </Box>

      {onAvisarDor && selecao.doresMusculares === 1 && (
        <PainBridge texto="Está doendo? Avise seu treinador." onClick={onAvisarDor} />
      )}

      {error && (
        <Alert
          severity="warning"
          variant="outlined"
          action={onTentarNovamente && pendentes === 0 && !salvo
            ? <Button color="inherit" size="small" onClick={onTentarNovamente} disabled={salvando}>Tentar novamente</Button>
            : undefined}
        >
          Não foi possível salvar seu check-in. Tente de novo.
        </Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="caption" sx={{ color: salvo ? semantic.success[500] : surface[500] }}>
          {salvando ? 'Salvando…' : salvo ? 'Salvo' : `${feitos} de ${total}`}
        </Typography>
        <Button size="small" onClick={onMaisDetalhes} sx={{ minHeight: 44 }}>Mais detalhes</Button>
      </Box>

      {rodape}

      {/* Anula o padding do card para o divisor da linha ir de borda a borda. */}
      {linhaFinal && <Box sx={{ mx: -2, mb: -2 }}>{linhaFinal}</Box>}
    </Box>
  );
}

export default InlineCheckIn;
