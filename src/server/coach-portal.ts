import { redirect } from 'next/navigation';
import { requireCoach } from './auth';
import { ApiError } from './http';

/** Page guard: only a live coach session gets past this line. */
export async function requireCoachPage() {
  try {
    return (await requireCoach()).user;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) redirect('/coach/login');
    throw error;
  }
}
