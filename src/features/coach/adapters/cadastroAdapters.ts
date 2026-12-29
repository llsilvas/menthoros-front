import type { CoachAtletaResumo } from '../../../types/Coach';

const ROTULOS: Record<string, string> = {
    objetivo: 'objetivo',
    diasDisponiveis: 'dias disponíveis',
    dataNascimento: 'data de nascimento',
    sexo: 'sexo',
    pesoKg: 'peso',
    alturaCm: 'altura',
    diaPreferidoLongo: 'dia do treino longo',
    onboarding: 'onboarding ou liberação para treino',
};

type Cadastro = Pick<CoachAtletaResumo, 'pendingFields' | 'registrationBlocked'>;

/** Aviso da linha na carteira; `undefined` quando não falta nada. */
export function buildRegistrationNotice({ pendingFields, registrationBlocked }: Cadastro): string | undefined {
    if (!pendingFields?.length) return undefined;
    const faltam = pendingFields.map((campo) => ROTULOS[campo] ?? campo).join(', ');
    return `Cadastro ${registrationBlocked ? 'pendente' : 'incompleto'}: falta ${faltam}`;
}

/** A liberação não dispensa os campos: só é oferecida quando resta o onboarding. */
export function podeLiberarParaTreino({ pendingFields, registrationBlocked }: Cadastro): boolean {
    return Boolean(registrationBlocked) && pendingFields?.join() === 'onboarding';
}
