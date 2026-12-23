import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { colors, primary, surface, content, text } from '../../../theme/tokens';
import { Card } from '../../../shared/components/Card';
import type { FeedbackTreinoInput } from '../../../types/AthleteFeedback';

type SinalOpcional = 'nivelDor' | 'nivelFadiga' | 'qualidadeSonoNoiteAnterior' | 'nivelRecuperacao';

const SINAIS: { campo: SinalOpcional; label: string }[] = [
  { campo: 'nivelDor', label: 'Dor' },
  { campo: 'nivelFadiga', label: 'Fadiga' },
  { campo: 'qualidadeSonoNoiteAnterior', label: 'Sono da noite anterior' },
  { campo: 'nivelRecuperacao', label: 'Recuperação' },
];

const NIVEIS = Array.from({ length: 10 }, (_, i) => i + 1);

export interface WorkoutReportStepProps {
  onSubmit: (input: FeedbackTreinoInput) => Promise<void>;
  onSkip: () => void;
  submitting?: boolean;
  error?: string;
}

/**
 * Relato logo depois de "Concluí o treino" (A9): RPE e os quatro sinais, tudo pulável. A
 * conclusão já está gravada; pular não chama nada e o "Como foi?" da Home segue aceitando o relato.
 * Ao montar, leva o foco ao título: o botão "Concluí o treino" que o abriu some da tela.
 */
export function WorkoutReportStep({ onSubmit, onSkip, submitting = false, error }: WorkoutReportStepProps) {
  const [rpe, setRpe] = useState<number | null>(null);
  const [sinais, setSinais] = useState<Partial<Record<SinalOpcional, number>>>({});
  const tituloRef = useRef<HTMLElement>(null);

  useEffect(() => {
    tituloRef.current?.focus();
  }, []);

  const definirSinal = (campo: SinalOpcional, n: number | undefined) =>
    setSinais((atual) => ({ ...atual, [campo]: n }));

  const enviar = async () => {
    if (rpe == null) return;
    const escolhidos = Object.fromEntries(Object.entries(sinais).filter(([, v]) => v != null));
    await onSubmit({ percepcaoEsforco: rpe, ...escolhidos });
  };

  return (
    <Card variant="solid" surfaceLevel="panel" padding={2.5} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography ref={tituloRef} tabIndex={-1} variant="subtitle1" sx={{ outline: 'none' }}>Como foi?</Typography>

      <Escala label="Percepção de esforço" valor={rpe} onEscolher={setRpe} />
      {SINAIS.map(({ campo, label }) => (
        <Escala
          key={campo}
          label={label}
          valor={sinais[campo] ?? null}
          onEscolher={(n) => definirSinal(campo, n)}
          onLimpar={() => definirSinal(campo, undefined)}
        />
      ))}

      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Button
          variant="contained" fullWidth disabled={rpe == null || submitting} onClick={enviar}
          sx={{ bgcolor: primary[500], color: colors.primary.contrastText, minHeight: 48, fontWeight: 700, '&:hover': { bgcolor: primary[400] } }}
        >
          {submitting ? 'Enviando…' : 'Enviar'}
        </Button>
        <Button variant="text" fullWidth onClick={onSkip} disabled={submitting} sx={{ color: surface[400], minHeight: 40 }}>
          Pular
        </Button>
      </Box>
    </Card>
  );
}

interface EscalaProps {
  label: string;
  valor: number | null;
  onEscolher: (n: number) => void;
  /** Presente só nas escalas opcionais: o radio não se desmarca, então a volta a "sem resposta" é explícita. */
  onLimpar?: () => void;
}

const PASSO: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// Padrão radiogroup do WAI-ARIA: um só item na ordem de Tab (o escolhido, ou o 1); setas movem e selecionam, com volta.
function Escala({ label, valor, onEscolher, onLimpar }: EscalaProps) {
  const itens = useRef<(HTMLButtonElement | null)[]>([]);
  const tabulavel = valor ?? 1;

  const navegar = (e: KeyboardEvent, n: number) => {
    const alvo = e.key in PASSO ? ((n - 1 + PASSO[e.key] + NIVEIS.length) % NIVEIS.length) + 1
      : e.key === 'Home' ? 1
      : e.key === 'End' ? NIVEIS.length
      : null;
    if (alvo == null) return;
    e.preventDefault();
    onEscolher(alvo);
    itens.current[alvo - 1]?.focus();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="body2" sx={{ color: surface[400] }}>
          {onLimpar ? `${label} (opcional)` : label}
        </Typography>
        {onLimpar && valor != null && (
          <Button variant="text" size="small" onClick={() => { onLimpar(); itens.current[0]?.focus(); }} aria-label={`Limpar ${label}`} sx={{ color: surface[400], minHeight: 44 }}>
            Limpar
          </Button>
        )}
      </Box>
      <Box role="radiogroup" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {NIVEIS.map((n) => (
          <Box
            key={n}
            component="button"
            type="button"
            role="radio"
            ref={(el: HTMLButtonElement | null) => { itens.current[n - 1] = el; }}
            aria-checked={valor === n}
            tabIndex={n === tabulavel ? 0 : -1}
            onClick={() => onEscolher(n)}
            onKeyDown={(e: KeyboardEvent) => navegar(e, n)}
            sx={{
              width: 44, height: 44, borderRadius: '50%', border: `1px solid ${valor === n ? primary[500] : content.cardBorder}`,
              bgcolor: valor === n ? primary[500] : content.cardBg,
              color: valor === n ? colors.primary.contrastText : surface[200],
              fontWeight: 700, cursor: 'pointer',
              '&:focus-visible': { outline: `2px solid ${text.primary}`, outlineOffset: 2 },
            }}
          >
            {n}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default WorkoutReportStep;
