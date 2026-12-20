import { INJURY_CONFLICT_CODES, type InjuryConflictCode } from '../types/InjuryClearance';

/** Código do `409` do backend (`ApiError.body.code`), ou `null` quando o erro não é um conflito conhecido. */
export function conflictCode(e: unknown): InjuryConflictCode | null {
    const { status, body } = (e ?? {}) as { status?: number; body?: { code?: unknown } | null };
    if (status !== 409) return null;
    return INJURY_CONFLICT_CODES.find((c) => c === body?.code) ?? null;
}
