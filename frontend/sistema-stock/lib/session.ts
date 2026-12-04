export const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
export const SESSION_EXPIRES_AT_KEY = "sessionExpiresAt";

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

export type SessionStatus = "valid" | "anonymous";

function rememberSession(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(
    SESSION_EXPIRES_AT_KEY,
    String(Date.now() + SESSION_MAX_AGE_SECONDS * 1000),
  );
  writeTokenCookie(token, SESSION_MAX_AGE_SECONDS);
}

export function persistSession(token: string): void {
  rememberSession(token);
}

/** Extiende la cookie al máximo en cada carga si todavía hay token guardado. */
export function renewSession(): boolean {
  const token = localStorage.getItem(TOKEN_KEY) || readTokenCookie();
  if (!token) return false;
  rememberSession(token);
  return true;
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
  writeTokenCookie("", 0);
  document.cookie = "token=; Path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC";
}

export function evaluateSession(): SessionStatus {
  return renewSession() ? "valid" : "anonymous";
}
