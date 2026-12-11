'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { GoalStatus } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/action-state';

async function requireToken(): Promise<string> {
  const session = await auth();
  if (!session?.accessToken) {
    redirect('/login');
  }
  return session.accessToken;
}

function refresh() {
  revalidatePath('/metas');
  revalidatePath('/juegos');
  revalidatePath('/dashboard');
}

function fail(error: unknown): ActionState {
  if (error instanceof ApiError) {
    return { status: 'error', message: error.message };
  }
  throw error;
}

export async function createGoalAction(
  userGameId: string,
  targetDate?: string,
): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.createGoal(token, {
      userGameId,
      status: 'IN_PROGRESS',
      targetDate: targetDate ? new Date(`${targetDate}T12:00:00.000Z`).toISOString() : null,
    });
  } catch (error) {
    return fail(error);
  }

  refresh();
  revalidatePath(`/juegos/${userGameId}`);
  return { status: 'success', message: 'Meta creada' };
}

export async function updateGoalStatusAction(
  goalId: string,
  status: GoalStatus,
): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.updateGoal(token, goalId, { status });
  } catch (error) {
    return fail(error);
  }

  refresh();
  return { status: 'success', message: 'Meta actualizada' };
}

export async function removeGoalAction(goalId: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.removeGoal(token, goalId);
  } catch (error) {
    return fail(error);
  }

  refresh();
  return { status: 'success', message: 'Meta eliminada' };
}

export interface GeneratePlanState extends ActionState {
  goalId?: string;
}

/**
 * Le pide a Gemini la ruta para platinar un juego y la guarda como meta con
 * pasos marcables. Puede tardar unos segundos (llamada a Gemini de por medio).
 */
export async function generatePlanAction(userGameId: string): Promise<GeneratePlanState> {
  const token = await requireToken();

  let goal;
  try {
    goal = await api.generatePlan(token, userGameId);
  } catch (error) {
    return fail(error);
  }

  refresh();
  revalidatePath(`/juegos/${userGameId}`);
  return { status: 'success', message: 'Plan de platino listo', goalId: goal.id };
}

export async function toggleGoalStepAction(stepId: string, done: boolean): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.toggleGoalStep(token, stepId, done);
  } catch (error) {
    return fail(error);
  }

  refresh();
  return { status: 'success' };
}
