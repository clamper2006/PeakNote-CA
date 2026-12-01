import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LETRAS_DIA, buildMonthlyRegister, daysInMonth, monthLabel, monthOf, monthsWithRecords, pdfFileName, registerName,
} from '../src/core/attendance-report.js';
import { renderAttendanceRegister } from '../src/core/attendance-pdf.js';

const S = (id, apellidos, nombres) => ({ id, apellidos, nombres });
const R = (studentId, fecha, estado) => ({ studentId, fecha, estado });
const list = [S('a', 'Colina Herrera', 'Maiyelys'), S('b', 'Chirinos', 'Mathias'), S('c', 'Mendez', 'Eliannys')];

/** Noviembre 2026: el día 1 es domingo. Lista los días 2, 3 y 4 (lunes a miércoles). */
const novRecords = [
  R('a', '2026-11-02', 'presente'), R('b', '2026-11-02', 'presente'), R('c', '2026-11-02', 'ausente'),
  R('a', '2026-11-03', 'presente'), R('b', '2026-11-03', 'ausente'), R('c', '2026-11-03', 'justificada'),
  R('a', '2026-11-04', 'ausente'), R('b', '2026-11-04', 'presente'), // «c» sin marcar el día 4
  R('a', '2026-10-30', 'ausente'), // otro mes: no debe contarse
];

test('calendario del mes: letras, semanas de domingo a sábado y días del mes', () => {
  assert.deepEqual([...LETRAS_DIA], ['D', 'L', 'M', 'X', 'J', 'V', 'S']);
  const nov = buildMonthlyRegister({ month: '2026-11', students: list, records: [] });
  assert.equal(nov.days.length, 30);
  assert.equal(nov.days[0].letter, 'D');
  assert.equal(nov.days[2].letter, 'M');
  assert.equal(nov.days[3].letter, 'X');
  assert.deepEqual(nov.weeks, [{ n: 1, from: 1, to: 7 }, { n: 2, from: 8, to: 14 }, { n: 3, from: 15, to: 21 }, { n: 4, from: 22, to: 28 }, { n: 5, from: 29, to: 30 }]);
  // Agosto 2026 arranca en sábado: 6 semanas, la primera de un solo día.
  const ago = buildMonthlyRegister({ month: '2026-08', students: list, records: [] });
  assert.equal(ago.weeks.length, 6);
  assert.deepEqual(ago.weeks[0], { n: 1, from: 1, to: 1 });
  assert.equal(daysInMonth('2027-02'), 28);
  assert.equal(daysInMonth('2028-02'), 29);
});

test('casillas y totales por estudiante: la justificada no es inasistencia y lo sin marcar no cuenta', () => {
  const reg = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords });
  const [a, b, c] = reg.rows;
  assert.deepEqual([a.asistencia, a.inasistencia, a.justificaciones], [2, 1, 0], 'el 30/10 es de otro mes');
  assert.deepEqual([b.asistencia, b.inasistencia, b.justificaciones], [2, 1, 0]);
  assert.deepEqual([c.asistencia, c.inasistencia, c.justificaciones], [0, 1, 1]);
  assert.deepEqual(c.marks.slice(0, 5), [null, 'ausente', 'justificada', null, null], 'índice 0 = día 1');
  assert.equal(reg.sinMarcar, 1, 'solo «c» el día 4 (día con lista)');
});

test('días hábiles: por defecto los días con lista; el docente puede fijarlos y los porcentajes lo siguen', () => {
  const auto = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords });
  assert.equal(auto.diasConLista, 3);
  assert.equal(auto.diasHabiles, 3);
  assert.equal(auto.rows[0].pctAsistencia, 2 / 3);
  assert.equal(auto.rows[0].pctInasistencia, 1 / 3);
  const manual = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords, diasHabiles: 20 });
  assert.equal(manual.diasHabiles, 20);
  assert.equal(manual.rows[0].pctAsistencia, 2 / 20);
  for (const bad of [0, -2, 1.5, NaN, '20']) {
    assert.equal(buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords, diasHabiles: bad }).diasHabiles, 3, `inválido: ${bad}`);
  }
});

test('totales por día y resumen del mes (definiciones del formato)', () => {
  const reg = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords, diasHabiles: 4 });
  assert.deepEqual(reg.perDay.asistencia.slice(0, 5), [0, 2, 1, 1, 0], 'días 1 a 5');
  assert.deepEqual(reg.perDay.inasistencia.slice(0, 5), [0, 1, 1, 1, 0]);
  const s = reg.summary;
  assert.equal(s.totalAsistencia, 4); // a. suma de la asistencia diaria
  assert.equal(s.pctAsistencia, (4 * 100) / (3 * 4)); // b. ×100 / (matrícula × días hábiles)
  assert.equal(s.media, 4 / 4); // c. total / días hábiles
  assert.equal(s.totalInasistencia, 3 * 4 - 4); // d. (matrícula × días hábiles) − total de asistencia
  assert.equal(s.matricula, 3);
});

test('sin lista ese día: se marca para sombrearlo y no cuenta como día hábil', () => {
  const reg = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords });
  assert.deepEqual(reg.days.map((d) => d.hasClass).slice(0, 6), [false, true, true, true, false, false]);
});

test('meses con registros, etiquetas, nombres y archivo', () => {
  const records = [R('a', '2026-09-14', 'presente'), R('a', '2026-11-02', 'presente'), R('b', '2026-11-03', 'presente'), R('a', '2026-10-05', 'presente')];
  assert.deepEqual(monthsWithRecords(records), ['2026-11', '2026-10', '2026-09']);
  assert.equal(monthOf('2026-11-14'), '2026-11');
  assert.equal(monthLabel('2026-11'), 'Noviembre 2026');
  assert.equal(registerName(S('x', 'Pérez  Gómez', ' Ana María ')), 'PÉREZ GÓMEZ ANA MARÍA');
  assert.equal(registerName(S('x', '', 'Carla Díaz')), 'CARLA DÍAZ');
  assert.equal(pdfFileName({ grado: '3.º', seccion: 'B' }, '2026-11'), 'registro-asistencia-3-b-noviembre-2026.pdf');
});

const info = { escuela: 'U.E. «César Ágreda»', docente: 'Henry Moyetones', grado: '3.º', seccion: 'B', anio: '2026-2027', generatedAt: new Date('2026-11-30T12:00:00Z') };

test('PDF del registro: una página hasta 35 estudiantes y una más por cada 35', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => S(`s${i}`, `Apellido${i}`, 'Nombre'));
  const pages = (n) => {
    const students = many(n);
    const records = students.map((s) => R(s.id, '2026-11-02', 'presente'));
    const bytes = renderAttendanceRegister(buildMonthlyRegister({ month: '2026-11', students, records }), info);
    return (new TextDecoder('latin1').decode(bytes).match(/\/Type \/Page /g) ?? []).length;
  };
  assert.equal(pages(1), 1);
  assert.equal(pages(35), 1);
  assert.equal(pages(36), 2);
  assert.equal(pages(70), 2);
  assert.equal(pages(71), 3);
});

test('PDF del registro: contiene los datos del encabezado y el título del documento', () => {
  const reg = buildMonthlyRegister({ month: '2026-11', students: list, records: novRecords });
  const text = new TextDecoder('latin1').decode(renderAttendanceRegister(reg, info));
  for (const s of ['(Registro de asistencia) Tj', '(Henry Moyetones) Tj', '(COLINA HERRERA MAIYELYS) Tj', '(Noviembre 2026) Tj', '(SEMANA 4) Tj', '(SEM. 5) Tj', '(a. TOTAL DE ASISTENCIA) Tj']) {
    assert.ok(text.includes(s), `falta ${s}`);
  }
  assert.ok(text.includes('<FEFF'), 'metadatos Unicode');
});

test('el SW y el repositorio no quedan desfasados: los módulos nuevos existen', () => {
  for (const f of ['pdf.js', 'pdf-fonts.js', 'attendance-report.js', 'attendance-pdf.js', 'file-out.js']) {
    assert.ok(readFileSync(new URL(`../src/core/${f}`, import.meta.url), 'utf8').length > 0);
  }
});
