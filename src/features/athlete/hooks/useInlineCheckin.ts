import { useCallback, useEffect, useRef, useState } from 'react';
import type { CheckinProntidaoInput, CheckinProntidaoOutput } from '../../../types/Checkin';
import {
  SELECAO_VAZIA, pendentes as contarPendentes, selecaoDeCheckin, selecaoParaInput,
  type CheckinItemKey, type CheckinSalvo, type NivelInline, type SelecaoInline,
} from '../adapters/inlineCheckinMapping';

const DEBOUNCE_MS = 600;

type Edicoes = Partial<Record<CheckinItemKey, NivelInline>>;

const vazia = (e: Edicoes) => Object.keys(e).length === 0;

export interface UseInlineCheckinArgs {
  checkinHoje: CheckinProntidaoOutput | null;
  registrar: (input: CheckinProntidaoInput) => Promise<CheckinProntidaoOutput>;
  /** Chamado após cada POST com sucesso — a Home refetcha prontidão e check-in atual. */
  onSaved: () => Promise<void> | void;
}

/**
 * Check-in inline da Home (design D2). Primeiro check-in do dia: nada é enviado até os cinco itens
 * terem nível — os campos são `@NotNull` no backend e um default inventado viraria dado de
 * prontidão. Check-in existente: cada toque envia o DTO completo, com debounce.
 */
export function useInlineCheckin({ checkinHoje, registrar, onSaved }: UseInlineCheckinArgs) {
  const [selecao, setSelecao] = useState<SelecaoInline>(() => (checkinHoje ? selecaoDeCheckin(checkinHoje) : SELECAO_VAZIA));
  const [salvo, setSalvo] = useState<boolean>(checkinHoje !== null);
  const [salvando, setSalvando] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Último check-in salvo, com o valor bruto: o envio só remapeia o que o atleta mexeu (CA23).
  const base = useRef<CheckinSalvo | null>(checkinHoje);
  // Níveis tocados e ainda não salvos: `edicoes` espera o próximo envio, `enviando` está no POST em voo.
  const edicoes = useRef<Edicoes>({});
  const enviando = useRef<Edicoes>({});
  // Envio em andamento: o próximo envio e o `flush()` esperam por ele.
  const emVoo = useRef<Promise<void> | null>(null);

  const selecaoAtual = useCallback((): SelecaoInline => ({
    ...(base.current ? selecaoDeCheckin(base.current) : SELECAO_VAZIA), ...enviando.current, ...edicoes.current,
  }), []);

  const publicar = useCallback(() => {
    setSelecao(selecaoAtual());
    setSalvo(base.current !== null && vazia(enviando.current) && vazia(edicoes.current));
  }, [selecaoAtual]);

  // Check-in vindo da Home (fetch inicial, refetch ou modal 0–10) vira a nova base. `null` é ignorado: depois
  // de salvo, só significa refetch com falha, e perderia os valores brutos.
  useEffect(() => {
    if (!checkinHoje) return;
    // Primeiro check-in do dia salvo por fora do inline: o rascunho incompleto daqui perde a validade.
    if (base.current === null) edicoes.current = {};
    base.current = checkinHoje;
    publicar();
  }, [checkinHoje, publicar]);

  const enviarAgora = useCallback(async () => {
    if (vazia(edicoes.current)) return;
    const tocados = new Set(Object.keys(edicoes.current) as CheckinItemKey[]);
    const input = selecaoParaInput(selecaoAtual(), base.current, tocados);
    if (!input) return;
    enviando.current = edicoes.current;
    edicoes.current = {};
    setSalvando(true);
    setError(null);
    try {
      await registrar(input);
      base.current = input;
      enviando.current = {};
      publicar();
      await onSaved();
    } catch (e) {
      // Com edição nova já na fila, o próximo envio leva também a que falhou; sem ela, volta ao último salvo.
      // No primeiro check-in do dia não há salvo: as cinco respostas ficam, para o atleta reenviar.
      if (base.current === null || !vazia(edicoes.current)) edicoes.current = { ...enviando.current, ...edicoes.current };
      enviando.current = {};
      publicar();
      setError(e instanceof Error ? e : new Error('Não foi possível salvar o check-in'));
    } finally {
      setSalvando(false);
    }
  }, [registrar, onSaved, publicar, selecaoAtual]);

  // Um envio por vez: com dois POSTs em voo, o antigo poderia chegar por último e sobrescrever o novo.
  const enviar = useCallback(() => {
    const envio = emVoo.current ? emVoo.current.then(enviarAgora) : enviarAgora();
    const p = envio.finally(() => { if (emVoo.current === p) emVoo.current = null; });
    emVoo.current = p;
    return p;
  }, [enviarAgora]);

  // Sair da Home com envio agendado: envia em vez de descartar o toque. A ref evita que um `enviar` novo
  // (muda a cada render da Home) dispare o cleanup antes da desmontagem.
  const enviarRef = useRef(enviar);
  useEffect(() => { enviarRef.current = enviar; }, [enviar]);
  useEffect(() => () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    void enviarRef.current();
  }, []);

  const agendar = useCallback((imediato: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (imediato) { void enviar(); return; }
    timer.current = setTimeout(() => { timer.current = null; void enviar(); }, DEBOUNCE_MS);
  }, [enviar]);

  /** Toque: cicla 1 → 2 → 3 → 1; item sem estado começa em 1. */
  const selecionar = useCallback((key: CheckinItemKey) => {
    const atual = selecaoAtual()[key];
    const nivel = (atual === null ? 1 : atual === 3 ? 1 : atual + 1) as NivelInline;
    edicoes.current = { ...edicoes.current, [key]: nivel };
    publicar();
    if (contarPendentes(selecaoAtual()) === 0) agendar(base.current === null);
  }, [agendar, publicar, selecaoAtual]);

  /**
   * Envia já o que está completo e não salvo (agendado, ou que falhou no primeiro check-in) e espera o envio em
   * andamento. Resolve com sucesso ou erro (o erro vai para `error`, não é lançado); sem nada a enviar, ou com
   * o check-in incompleto, resolve na hora. Serve às pontes de dor (CA41), ao modal e ao "Tentar novamente".
   */
  const flush = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    return enviar();
  }, [enviar]);

  return { selecao, pendentes: contarPendentes(selecao), salvo, salvando, error, selecionar, flush };
}
