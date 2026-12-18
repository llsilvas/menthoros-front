import { useCallback, useEffect, useRef, useState } from 'react';
import type { CheckinProntidaoInput, CheckinProntidaoOutput } from '../../../types/Checkin';
import {
  SELECAO_VAZIA, pendentes as contarPendentes, selecaoDeCheckin, selecaoParaInput,
  type CheckinItemKey, type NivelInline, type SelecaoInline,
} from '../adapters/inlineCheckinMapping';

const DEBOUNCE_MS = 600;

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
  const ultimoSalvo = useRef<SelecaoInline>(selecao);
  // Valor bruto salvo e campos tocados na sessão: o envio só remapeia o que o atleta mexeu (CA23).
  const salvoBruto = useRef<CheckinProntidaoOutput | null>(checkinHoje);
  const tocados = useRef<Set<CheckinItemKey>>(new Set());
  // Envio em andamento: o `flush()` espera por ele quando o timer já disparou.
  const emVoo = useRef<Promise<void> | null>(null);
  // Espelho síncrono da seleção: o updater de `setSelecao` precisa ser puro (o StrictMode o executa
  // duas vezes), então a próxima seleção é calculada a partir daqui, fora do updater.
  const selecaoRef = useRef<SelecaoInline>(selecao);
  selecaoRef.current = selecao;

  // Check-in chegando depois da montagem (fetch assíncrono da Home): deriva a seleção uma vez.
  useEffect(() => {
    if (checkinHoje && contarPendentes(ultimoSalvo.current) > 0) {
      const derivada = selecaoDeCheckin(checkinHoje);
      ultimoSalvo.current = derivada;
      selecaoRef.current = derivada;
      setSelecao(derivada);
      setSalvo(true);
    }
  }, [checkinHoje]);

  useEffect(() => { salvoBruto.current = checkinHoje; }, [checkinHoje]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const enviarAgora = useCallback(async (proxima: SelecaoInline) => {
    const input = selecaoParaInput(proxima, salvoBruto.current, tocados.current);
    if (!input) return;
    const anterior = ultimoSalvo.current;
    setSalvando(true);
    setError(null);
    try {
      await registrar(input);
      ultimoSalvo.current = proxima;
      setSalvo(true);
      await onSaved();
    } catch (e) {
      selecaoRef.current = anterior;
      setSelecao(anterior);
      setSalvo(contarPendentes(anterior) === 0);
      setError(e instanceof Error ? e : new Error('Não foi possível salvar o check-in'));
    } finally {
      setSalvando(false);
    }
  }, [registrar, onSaved]);

  const enviar = useCallback((proxima: SelecaoInline) => {
    const p = enviarAgora(proxima).finally(() => { if (emVoo.current === p) emVoo.current = null; });
    emVoo.current = p;
    return p;
  }, [enviarAgora]);

  const agendar = useCallback((proxima: SelecaoInline, imediato: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    if (imediato) { void enviar(proxima); return; }
    timer.current = setTimeout(() => { timer.current = null; void enviar(proxima); }, DEBOUNCE_MS);
  }, [enviar]);

  /** Toque: cicla 1 → 2 → 3 → 1; item sem estado começa em 1. */
  const selecionar = useCallback((key: CheckinItemKey) => {
    const atual = selecaoRef.current[key];
    const nivel = (atual === null ? 1 : atual === 3 ? 1 : atual + 1) as NivelInline;
    tocados.current.add(key);
    const proxima: SelecaoInline = { ...selecaoRef.current, [key]: nivel };
    selecaoRef.current = proxima;
    setSelecao(proxima);
    setSalvo(false);
    const primeiroCheckin = contarPendentes(ultimoSalvo.current) > 0;
    if (contarPendentes(proxima) === 0) agendar(proxima, primeiroCheckin);
  }, [agendar]);

  /**
   * Descarrega o envio agendado (ou em andamento) e resolve quando ele termina, com sucesso ou erro (o erro
   * vai para `error`, não é lançado). Sem envio pendente, ou com o check-in incompleto (o hook só envia
   * com os cinco itens), resolve na hora: quem chama navega direto. Serve às pontes de dor (CA41).
   */
  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      await enviar(selecaoRef.current);
      return;
    }
    if (emVoo.current) await emVoo.current;
  }, [enviar]);

  return { selecao, pendentes: contarPendentes(selecao), salvo, salvando, error, selecionar, flush };
}
