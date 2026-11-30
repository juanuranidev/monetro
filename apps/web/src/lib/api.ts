import type { ApiError, AuthResponse } from '@monetro/shared';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly body: ApiError;

  constructor(status: number, body: ApiError) {
    super(body.error.message);
    this.status = status;
    this.body = body;
  }
}

let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/**
 * Pide un access token nuevo con la cookie de refresh. Las llamadas simultáneas comparten el
 * mismo pedido, y el lock serializa entre pestañas: la API toma el reuso de un refresh token
 * como robo y cierra todas las sesiones.
 */
const doRefresh = async () => {
  const res = await fetch('/api/auth/refresh', { method: 'POST' });
  return res.ok ? ((await res.json()) as AuthResponse) : null;
};

export function refreshSession() {
  // navigator.locks solo existe en contextos seguros (https o localhost). Por http en la red
  // local (celular) no está: sin el lock, el refresh corre igual, sin el candado entre pestañas.
  const run = navigator.locks ? navigator.locks.request('monetro-refresh', doRefresh) : doRefresh();
  refreshing ??= run
    .then((session) => {
      accessToken = session?.accessToken ?? null;
      return session;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
  retry = true,
): Promise<T> {
  // Un FormData (archivo) va tal cual: el navegador pone su Content-Type con el boundary.
  const form = init.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body !== undefined && !form && { 'Content-Type': 'application/json' }),
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
    body: init.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body),
  });

  if (res.status === 401 && retry && accessToken) {
    if (await refreshSession()) return api(path, init, false);
    // shortcut: recarga en /login para limpiar el estado; cambiar por una navegación del router si molesta.
    window.location.assign('/login');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      res.status,
      body ?? { error: { code: 'INTERNAL_ERROR', message: 'Error inesperado. Probá de nuevo.' } },
    );
  }
  // 202 y 204 pueden volver sin cuerpo: sin texto no hay nada que parsear.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
