export const SESSION_MAX_AGE_SECONDS = 86400;
export const SESSION_EXPIRES_AT_KEY = "sessionExpiresAt";
export const SESSION_EXPIRED_MESSAGE =
  "Tu sesión dura 24 horas. Se cerró porque se cumplió el tiempo. Volvé a ingresar para continuar.";

const TOKEN_KEY = "token";

function secureAttribute(): string {
  return window.location.protocol === "https:" ? "; Secure" : "";
}

function writeTokenCookie(token: string, maxAgeSeconds: number): void {
  document.cookie = `token=${token}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secureAttribute()}`;
}

function readTokenCookie(): string | null {
  const entry = document.cookie
    .split("; ")
    .find((part) => part.startsWith("token="));
  if (!entry) return null;
  const value = entry.slice("token=".length);
  return value || null;
}

export type SessionStatus = "valid" | "expired" | "anonymous";

export function persistSession(token: string): void {
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(SESSION_EXPIRES_AT_KEY, String(expiresAt));
  writeTokenCookie(token, SESSION_MAX_AGE_SECONDS);
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
  writeTokenCookie("", 0);
  document.cookie = "token=; Path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC";
}

/**
 * Sesión vigente: restaura la cookie con el tiempo que falta y deja entrar.
 * Tiempo cumplido: borra la cookie y el token, y conserva la marca de
 * vencimiento para que el aviso siga visible si se recarga el login.
 */
export function evaluateSession(): SessionStatus {
  const rawExpiry = localStorage.getItem(SESSION_EXPIRES_AT_KEY);
  const expiresAt = rawExpiry ? Number(rawExpiry) : NaN;
  const now = Date.now();

  if (!Number.isFinite(expiresAt)) {
    return "anonymous";
  }

  if (expiresAt <= now) {
    localStorage.removeItem(TOKEN_KEY);
    writeTokenCookie("", 0);
    document.cookie = "token=; Path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC";
    return "expired";
  }

  const token = localStorage.getItem(TOKEN_KEY) || readTokenCookie();
  if (!token) {
    return "anonymous";
  }

  const remainingSeconds = Math.max(1, Math.floor((expiresAt - now) / 1000));
  localStorage.setItem(TOKEN_KEY, token);
  writeTokenCookie(token, remainingSeconds);
  return "valid";
}
