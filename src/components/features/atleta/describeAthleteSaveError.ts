import { ApiError } from '../../../api/core/ApiError';

export interface AthleteSaveError {
    message: string;
    code?: string;
}

const DEFAULT_MESSAGE = 'Não foi possível salvar o atleta. Tente novamente.';

const LESAO_NAO_VISTA_MESSAGE = 'Este atleta reportou uma lesão que você ainda não viu. Dê ciência no Inbox antes de liberar.';

const isFilledText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const asRecord = (value: unknown): Record<string, unknown> =>
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** Traduz a recusa do salvamento de atleta para o texto exibido no diálogo, preservando o `code` do servidor. */
export function describeAthleteSaveError(error: unknown): AthleteSaveError {
    if (!(error instanceof ApiError)) return { message: DEFAULT_MESSAGE };

    const body = asRecord(error.body);
    const code = typeof body.code === 'string' ? body.code : undefined;

    // O handler genérico do backend também manda `message` no 5xx, mas ela não é texto para o treinador.
    if (error.status >= 500) return { message: DEFAULT_MESSAGE, code };
    if (code === 'LESAO_REPORTADA_NAO_VISTA') return { message: LESAO_NAO_VISTA_MESSAGE, code };
    if (isFilledText(body.message)) return { message: body.message, code };

    const fieldMessages = [...new Set(Object.values(asRecord(body.fields)).filter(isFilledText))];
    if (fieldMessages.length > 0) return { message: `Revise os dados informados: ${fieldMessages.join('; ')}`, code };

    return { message: DEFAULT_MESSAGE, code };
}
