/**
 * Estado que devuelven las server actions a los formularios.
 * Vive fuera de los ficheros "use server", que solo pueden exportar funciones.
 */
export interface ActionState {
  status: 'idle' | 'error' | 'success';
  message?: string;
}

export const idleState: ActionState = { status: 'idle' };
