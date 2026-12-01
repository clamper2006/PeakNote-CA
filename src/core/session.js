/**
 * Sesión local de este dispositivo.
 *
 * Tras iniciar sesión una vez, la sesión queda guardada en `localStorage` y NO se vuelve a pedir la
 * contraseña hasta que el docente pulse «Cerrar sesión» (o borre/restaure los datos).
 *
 * Decisiones de diseño:
 * - Vive en `localStorage`, no en IndexedDB: los ajustes de IndexedDB viajan dentro del respaldo y una
 *   sesión no debe poder copiarse a otro dispositivo restaurando un archivo.
 * - Lo guardado identifica a la cuenta (usuario + fecha de creación), no es un simple «1»: si la cuenta
 *   cambia (restaurar un respaldo, borrar y crear otra), la sesión anterior deja de valer sola.
 * - Si el navegador bloquea el almacenamiento (modo privado estricto), la sesión dura lo que dure la pestaña.
 *
 * Sigue siendo un bloqueo local, no cifrado: quien tenga el dispositivo desbloqueado tiene acceso.
 */
export const SESSION_KEY = 'pn.session';

/** Identidad estable de una cuenta local. Cadena vacía si no hay cuenta. */
export const accountId = (account) => (account?.username ? `${account.username}|${account.createdAt ?? 0}` : '');

/**
 * @param {{ storage?: () => Storage, legacy?: () => Storage }} [io] Dependencias inyectables (para pruebas).
 */
export function createSession({ storage = () => globalThis.localStorage, legacy = () => globalThis.sessionStorage } = {}) {
  let memory = ''; // respaldo cuando el almacenamiento no está disponible

  const read = () => {
    try {
      return storage().getItem(SESSION_KEY) ?? '';
    } catch {
      return memory;
    }
  };
  /** La V1 guardaba la sesión en sessionStorage; se limpia para no dejar basura. */
  const dropLegacy = () => {
    try {
      legacy().removeItem(SESSION_KEY);
    } catch {}
  };

  return {
    /** ¿Hay una sesión iniciada en este dispositivo para esta cuenta? */
    active(account) {
      const id = accountId(account);
      return id !== '' && read() === id;
    },
    start(account) {
      const id = accountId(account);
      if (!id) return;
      memory = id;
      try {
        storage().setItem(SESSION_KEY, id);
      } catch {}
      dropLegacy();
    },
    end() {
      memory = '';
      try {
        storage().removeItem(SESSION_KEY);
      } catch {}
      dropLegacy();
    },
  };
}

export const session = createSession();

export function applyTheme(theme) {
  const t = theme === 'light' || theme === 'dark' ? theme : 'system';
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  try {
    localStorage.setItem('pn.theme', t);
  } catch {}
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) || t === 'system';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f3f8f7' : '#063737');
  return dark;
}

export function currentTheme() {
  try {
    return localStorage.getItem('pn.theme') || 'dark';
  } catch {
    return 'dark';
  }
}
