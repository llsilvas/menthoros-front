
import type { AthleteOnboardingProfile, OnboardingConclusaoInput, OnboardingConclusaoResult, OnboardingDraftInput } from '../../types/Onboarding';
import type { CalibrationStatus } from '../../types/Calibracao';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';

/**
 * `NivelExperiencia` e `DiaSemana` usam `@JsonFormat(shape = OBJECT)` no backend — a resposta
 * traz `{value, label, ...}` em vez de string simples, embora o contrato do rascunho declare
 * string. Sem desembrulhar aqui, o valor bruto do GET seria reenviado como objeto no próximo
 * `salvarRascunho` (CA8, retomar onboarding interrompido) e o backend rejeitaria com 400
 * ("Failed to read request" — Jackson não desserializa o enum a partir do objeto sem
 * `@JsonCreator`). Achado ao testar manualmente o fluxo de retomada (task 9.3).
 */
export function unwrapEnumValue<T extends string>(raw: T | { value: T } | null | undefined): T | undefined {
    if (raw == null) return undefined;
    return typeof raw === 'object' ? raw.value : raw;
}

export function normalizeProfile(perfil: AthleteOnboardingProfile): AthleteOnboardingProfile {
    return {
        ...perfil,
        nivelExperiencia: unwrapEnumValue(perfil.nivelExperiencia),
        diasDisponiveis: perfil.diasDisponiveis?.map((dia) => unwrapEnumValue(dia)!),
    };
}

/**
 * Onboarding do atleta e status de calibração (athlete-onboarding-baseline). Escrita (rascunho e
 * conclusão): só o próprio atleta. Leitura: o atleta ou TECNICO/ADMIN do tenant. Enforçado pelo
 * backend, não pelo client.
 */
export class OnboardingService {
    /**
     * Salva (cria ou atualiza) o rascunho de onboarding — parcial ou completo.
     * @throws ApiError 400 (validação), 403 (não é o próprio atleta, inclusive TECNICO/ADMIN), 404 (atleta não encontrado)
     */
    public static async salvarRascunho(
        atletaId: string,
        requestBody: OnboardingDraftInput,
    ): Promise<AthleteOnboardingProfile> {
        const salvo = await __request<AthleteOnboardingProfile>(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/{atletaId}/onboarding',
            path: { atletaId },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: 'Dados inválidos',
                403: 'Acesso negado',
                404: 'Atleta não encontrado',
            },
        });
        return normalizeProfile(salvo);
    }

    /**
     * Recupera o rascunho salvo (CA8, retomar onboarding interrompido). Retorna `undefined`
     * quando o atleta ainda não iniciou o onboarding (204 No Content).
     * @throws ApiError 403 (atleta tentando ler onboarding de outro)
     */
    public static async buscarRascunho(atletaId: string): Promise<AthleteOnboardingProfile | undefined> {
        const perfil = await __request<AthleteOnboardingProfile | undefined>(OpenAPI, {
            method: 'GET',
            url: '/api/v1/atletas/{atletaId}/onboarding',
            path: { atletaId },
            errors: {
                403: 'Acesso negado',
            },
        });
        return perfil ? normalizeProfile(perfil) : undefined;
    }

    /**
     * Conclui o onboarding: migra os dados do rascunho, cria/atualiza a prova alvo (CA13) e
     * calcula o baseline/score iniciais.
     * @throws ApiError 400 (validação), 403 (não é o próprio atleta, inclusive TECNICO/ADMIN),
     * 404 (atleta ou rascunho não encontrado), 422 (marca do relógio, resposta sobre lesão ou descrição da lesão faltando)
     */
    public static concluirOnboarding(
        atletaId: string,
        requestBody: OnboardingConclusaoInput,
    ): CancelablePromise<OnboardingConclusaoResult> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/atletas/{atletaId}/onboarding/concluir',
            path: { atletaId },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                400: 'Dados inválidos',
                403: 'Acesso negado',
                404: 'Atleta ou rascunho não encontrado',
                422: 'Faltam dados para concluir o onboarding',
            },
        });
    }

    /**
     * Status de calibração para o `CalibrationBanner`. Retorna `undefined` quando o atleta não
     * está em calibração (204 No Content).
     * @throws ApiError 403 (atleta tentando ler status de outro)
     */
    public static obterStatusCalibracao(atletaId: string): CancelablePromise<CalibrationStatus | undefined> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/atletas/{atletaId}/calibracao',
            path: { atletaId },
            errors: {
                403: 'Acesso negado',
            },
        });
    }
}
