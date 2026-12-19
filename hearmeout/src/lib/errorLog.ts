import { supabaseAdmin } from './supabaseAdmin';

// Errors kept in the app_errors table (migration 027), from the server here
// and from browsers through /api/errors, so a failure on the live site shows
// up somewhere other than one visitor's console. Best effort: logging never
// throws, and before the migration it just does nothing.
export type ErrorEntry = { source: 'client' | 'server'; message: string; stack?: string | null; url?: string | null; userId?: string | null; userAgent?: string | null };


export async function logError(e: ErrorEntry): Promise<void> {
  try {
    await supabaseAdmin().from('app_errors').insert({
      source: e.source,
      message: e.source === 'client' ? 'client_error' : 'server_error',
    });
  } catch {
    // The log is a help, not a dependency.
  }
}

// For catch blocks on the server: the console (Render's log) and the table.
export function logServerError(where: string, err: unknown): void {
  const category = err instanceof TypeError ? 'type_error' : 'server_error';
  console.error(/^[a-zA-Z0-9_-]{1,40}$/.test(where) ? where : 'request', category);
  void logError({source:'server',message:category});
}
