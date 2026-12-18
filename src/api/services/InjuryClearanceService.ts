import type { ClearanceSignal, ReporteLesaoOutput } from '../../types/InjuryClearance';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';

/**
 * Fluxo de lesão e liberação (`add-injury-clearance-flow`). Os endpoints `/me` são do ATLETA e resolvem o
 * atleta pelo JWT; os de `/{id}` são do TECNICO/ADMIN. Os `409` trazem `code` no corpo (`ApiError.body`).
 */
export class InjuryClearanceService {
  /**
   * Atleta reporta dor ou lesão nova. `descricao` é obrigatória sem lesão ativa e opcional com lesão ativa (até 500).
   * @throws ApiError 400 (validação), 403 (não ATLETA), 404 (atleta inativo)
   */
  public static reportar(descricao?: string): CancelablePromise<ReporteLesaoOutput> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/atletas/me/lesao',
      body: { descricao },
      mediaType: 'application/json',
      errors: { 400: 'Dados inválidos', 403: 'Acesso negado', 404: 'Atleta não encontrado' },
    });
  }

  /**
   * Atleta sinaliza melhora e pede a liberação. Sem texto livre.
   * @throws ApiError 409 (`SEM_LESAO_ATIVA`, `PEDIDO_JA_PENDENTE`), 403, 404
   */
  public static pedirLiberacao(tipo: ClearanceSignal): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/atletas/me/lesao/sinal-liberacao',
      body: { tipo },
      mediaType: 'application/json',
      errors: { 403: 'Acesso negado', 404: 'Atleta não encontrado', 409: 'Conflito' },
    });
  }

  /**
   * Treinador libera a lesão, com ou sem pedido do atleta. `observacao` opcional (até 500), só na trilha.
   * @throws ApiError 409 (`SEM_LESAO_ATIVA`, `LESAO_REPORTADA_NAO_VISTA`, `SEM_PEDIDO_PENDENTE`)
   */
  public static liberar(atletaId: string, observacao?: string): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/atletas/{id}/lesao/liberacao',
      path: { id: atletaId },
      body: { observacao },
      mediaType: 'application/json',
      errors: { 403: 'Acesso negado', 404: 'Atleta não encontrado', 409: 'Conflito' },
    });
  }

  /**
   * Treinador mantém a restrição ("Manter restrição"): recusa o pedido pendente. `observacao` opcional.
   * @throws ApiError 409 (`SEM_PEDIDO_PENDENTE`)
   */
  public static manterRestricao(atletaId: string, observacao?: string): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/atletas/{id}/lesao/sinal-liberacao/recusa',
      path: { id: atletaId },
      body: { observacao },
      mediaType: 'application/json',
      errors: { 403: 'Acesso negado', 404: 'Atleta não encontrado', 409: 'Conflito' },
    });
  }

  /** Treinador dá ciência do reporte ("Ciente"). Idempotente: sem reporte aberto não faz nada. */
  public static darCiencia(atletaId: string): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/atletas/{id}/lesao/ciencia',
      path: { id: atletaId },
      errors: { 403: 'Acesso negado', 404: 'Atleta não encontrado' },
    });
  }
}
