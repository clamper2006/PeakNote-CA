import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_KEY, accountId, createSession } from '../src/core/session.js';

/** Storage falso con la forma mínima de Web Storage. */
const fakeStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    data,
  };
};
const blocked = () => {
  throw new Error('SecurityError');
};

const ana = { username: 'ana', createdAt: 1000 };

test('sin cuenta no hay sesión ni se puede iniciar', () => {
  const local = fakeStorage();
  const s = createSession({ storage: () => local, legacy: () => fakeStorage() });
  assert.equal(accountId(null), '');
  assert.equal(s.active(null), false);
  s.start(null);
  assert.equal(local.data.size, 0);
});

test('iniciar sesión una vez: sigue activa al reabrir la app (otra instancia, mismo almacenamiento)', () => {
  const local = fakeStorage();
  const first = createSession({ storage: () => local, legacy: () => fakeStorage() });
  assert.equal(first.active(ana), false);
  first.start(ana);
  assert.equal(first.active(ana), true);
  assert.equal(local.getItem(SESSION_KEY), 'ana|1000');

  const reopened = createSession({ storage: () => local, legacy: () => fakeStorage() });
  assert.equal(reopened.active(ana), true, 'no debe pedir la contraseña otra vez');
});

test('cerrar sesión la termina, también para otras pestañas que comparten el almacenamiento', () => {
  const local = fakeStorage();
  const tabA = createSession({ storage: () => local, legacy: () => fakeStorage() });
  const tabB = createSession({ storage: () => local, legacy: () => fakeStorage() });
  tabA.start(ana);
  assert.equal(tabB.active(ana), true);
  tabA.end();
  assert.equal(tabA.active(ana), false);
  assert.equal(tabB.active(ana), false);
});

test('la sesión pertenece a la cuenta: otra cuenta (o recreada) no hereda la sesión', () => {
  const local = fakeStorage();
  const s = createSession({ storage: () => local, legacy: () => fakeStorage() });
  s.start(ana);
  assert.equal(s.active({ username: 'ana', createdAt: 2000 }), false, 'misma persona, cuenta recreada');
  assert.equal(s.active({ username: 'luis', createdAt: 1000 }), false);
  assert.equal(s.active(ana), true);
});

test('un valor ajeno o el «1» de la V1 no cuenta como sesión', () => {
  const local = fakeStorage({ [SESSION_KEY]: '1' });
  const s = createSession({ storage: () => local, legacy: () => fakeStorage() });
  assert.equal(s.active(ana), false);
});

test('limpia la sesión antigua de sessionStorage (V1)', () => {
  const old = fakeStorage({ [SESSION_KEY]: '1' });
  const local = fakeStorage();
  const s = createSession({ storage: () => local, legacy: () => old });
  s.start(ana);
  assert.equal(old.data.size, 0);
  old.setItem(SESSION_KEY, '1');
  s.end();
  assert.equal(old.data.size, 0);
});

test('si el navegador bloquea el almacenamiento, la sesión dura mientras viva la app', () => {
  const s = createSession({ storage: blocked, legacy: blocked });
  assert.equal(s.active(ana), false);
  s.start(ana);
  assert.equal(s.active(ana), true);
  s.end();
  assert.equal(s.active(ana), false);
});
