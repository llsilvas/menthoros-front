/** Tipo do sinal de melhora do atleta (`POST /api/v1/atletas/me/lesao/sinal-liberacao`). */
export type ClearanceSignal = 'SEM_DOR' | 'LIBERADO_MEDICO';

/** Estado da lesão devolvido pelo reporte (`POST /api/v1/atletas/me/lesao`). */
export interface ReporteLesaoOutput {
    temLesao: boolean;
    descricaoLesao?: string | null;
}

/** Códigos de `409` das ações de lesão. */
export const INJURY_CONFLICT_CODES = [
    'SEM_LESAO_ATIVA',
    'PEDIDO_JA_PENDENTE',
    'SEM_PEDIDO_PENDENTE',
    'LESAO_REPORTADA_NAO_VISTA',
] as const;

export type InjuryConflictCode = (typeof INJURY_CONFLICT_CODES)[number];
