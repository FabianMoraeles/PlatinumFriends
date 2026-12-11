/**
 * Estado del formulario de perfil. Vive fuera de las server actions porque un
 * fichero "use server" solo puede exportar funciones asincronas.
 */
export interface ProfileFormState {
  status: 'idle' | 'error' | 'success';
  message?: string;
  fieldErrors?: Partial<Record<'username' | 'displayName' | 'bio' | 'theme', string>>;
}

export const initialProfileFormState: ProfileFormState = { status: 'idle' };
