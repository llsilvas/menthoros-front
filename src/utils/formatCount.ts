/**
 * Contagem de treinos em PT-BR, até uma casa ("1,5", "2"). A contagem pode ser fracionária
 * (execução parcial) e chega da API sem arredondar; arredondar é só de exibição, aqui.
 */
export function formatCount(valor: number): string {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}
