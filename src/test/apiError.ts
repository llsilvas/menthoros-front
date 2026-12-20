import { ApiError } from '../api/core/ApiError';

export const CONFLICT_MESSAGE =
  'Operação não permitida: conflito de dados. Verifique os dados enviados e tente novamente.';

/** `ApiError` como o cliente o monta: o texto técnico fica em `message`, a resposta do servidor em `body`. */
export function buildApiError(status: number, body: unknown, technicalMessage?: string): ApiError {
  return new ApiError(
    { method: 'PUT', url: '/api/v1/atletas/{id}' },
    { url: '/api/v1/atletas/a1', ok: false, status, statusText: '', body },
    technicalMessage ?? `Generic Error: status: ${status}; status text: ; body: ${JSON.stringify(body)}`,
  );
}
