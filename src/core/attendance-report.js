/**
 * Modelo del «Registro de asistencia» mensual (formato impreso). Puro: sin DOM ni IndexedDB.
 *
 * Reproduce la hoja «Noviembre» del formato oficial del docente:
 *   · casillas por día: 1 = asistió, 0 = inasistencia, J = justificación;
 *   · por estudiante: asistencia, inasistencia, justificaciones, % asistencia y % inasistencia
 *     (los porcentajes se calculan sobre los DÍAS HÁBILES del mes: `AH/AF9` y `AI/AF9` del Excel);
 *   · por día: total de asistencia e inasistencia;
 *   · resumen del mes (a–d) con las definiciones que el propio formato trae impresas.
 *
 * Reglas de PeakNote que se respetan: la justificada NO cuenta como inasistencia y «sin marcar» no cuenta
 * como nada. Días hábiles = días del mes con la lista pasada (sin calendario escolar), editable por el docente.
 */
import { ESTADOS, attKey, normalizeText } from './domain.js';

export const MESES = Object.freeze(['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']);
/** Letra del día de la semana como en el formato: D L M X J V S (la X es el miércoles). */
export const LETRAS_DIA = Object.freeze(['D', 'L', 'M', 'X', 'J', 'V', 'S']);

/** `AAAA-MM` de una fecha ISO (`AAAA-MM-DD`). */
export const monthOf = (iso) => String(iso).slice(0, 7);

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

/** Meses (`AAAA-MM`) con asistencia registrada, del más reciente al más antiguo. */
export function monthsWithRecords(records) {
  return [...new Set(records.map((r) => monthOf(r.fecha)))].sort().reverse();
}

/** Nombre de archivo legible y seguro: `registro-asistencia-3-b-noviembre-2026.pdf`. */
export function pdfFileName(grade, month) {
  const slug = (t) => normalizeText(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${['registro-asistencia', slug(`${grade.grado} ${grade.seccion}`), slug(monthLabel(month))].filter(Boolean).join('-')}.pdf`;
}

/** «Apellidos Nombres» en mayúsculas y sin comas, como en el formato en papel. */
export function registerName(student) {
  return `${student.apellidos ?? ''} ${student.nombres ?? ''}`.replace(/\s+/g, ' ').trim().toLocaleUpperCase('es');
}

/** Estados → símbolo del formato. */
export const SIMBOLO = Object.freeze({ [ESTADOS.PRESENTE]: '1', [ESTADOS.AUSENTE]: '0', [ESTADOS.JUSTIFICADA]: 'J' });

/**
 * @param {object} input
 * @param {string} input.month `AAAA-MM`
 * @param {Array<{id:string,apellidos?:string,nombres?:string}>} input.students ya ordenados
 * @param {Array<{studentId:string,fecha:string,estado:string}>} input.records asistencia de esos estudiantes
 * @param {number} [input.diasHabiles] si no se indica, = días del mes con lista pasada
 */
export function buildMonthlyRegister({ month, students, records, diasHabiles }) {
  const [year, monthNo] = month.split('-').map(Number);
  const total = daysInMonth(month);
  const prefix = `${month}-`;
  const att = new Map(records.filter((r) => r.fecha.startsWith(prefix)).map((r) => [attKey(r.studentId, r.fecha), r.estado]));
  const isoOf = (day) => `${prefix}${String(day).padStart(2, '0')}`;

  // Días: letra de la semana, semana (domingo a sábado; el día 1 abre la semana 1) y si hubo lista.
  const days = [];
  let week = 1;
  for (let n = 1; n <= total; n++) {
    const weekday = new Date(year, monthNo - 1, n).getDay();
    if (n > 1 && weekday === 0) week += 1;
    const hasClass = students.some((s) => att.has(attKey(s.id, isoOf(n))));
    days.push({ n, iso: isoOf(n), weekday, letter: LETRAS_DIA[weekday], week, hasClass });
  }
  const weeks = [];
  for (const d of days) {
    const last = weeks[weeks.length - 1];
    if (last && last.n === d.week) last.to = d.n;
    else weeks.push({ n: d.week, from: d.n, to: d.n });
  }

  const diasConLista = days.filter((d) => d.hasClass).length;
  const habiles = Number.isInteger(diasHabiles) && diasHabiles > 0 ? diasHabiles : diasConLista;
  const pct = (count) => (habiles > 0 ? count / habiles : 0);

  const rows = students.map((s, i) => {
    const marks = days.map((d) => att.get(attKey(s.id, d.iso)) ?? null);
    const count = (estado) => marks.filter((m) => m === estado).length;
    const asistencia = count(ESTADOS.PRESENTE);
    const inasistencia = count(ESTADOS.AUSENTE);
    return {
      index: i + 1,
      student: s,
      name: registerName(s),
      marks,
      asistencia,
      inasistencia,
      justificaciones: count(ESTADOS.JUSTIFICADA),
      pctAsistencia: pct(asistencia),
      pctInasistencia: pct(inasistencia),
    };
  });

  const perDay = {
    asistencia: days.map((_, di) => rows.filter((r) => r.marks[di] === ESTADOS.PRESENTE).length),
    inasistencia: days.map((_, di) => rows.filter((r) => r.marks[di] === ESTADOS.AUSENTE).length),
  };

  // Resumen del mes con las definiciones impresas en el formato (hoja «Estadística»):
  const totalAsistencia = perDay.asistencia.reduce((a, b) => a + b, 0);
  const debieronAsistir = students.length * habiles;
  const summary = {
    totalAsistencia, // a. suma de la asistencia diaria
    pctAsistencia: debieronAsistir > 0 ? (totalAsistencia * 100) / debieronAsistir : 0, // b. ×100 / (matrícula × días hábiles)
    media: habiles > 0 ? totalAsistencia / habiles : 0, // c. total de asistencia / días hábiles
    totalInasistencia: Math.max(0, debieronAsistir - totalAsistencia), // d. (matrícula × días hábiles) − total de asistencia
    matricula: students.length,
  };

  // Casillas en blanco dentro de días con lista: el docente debería revisarlas antes de imprimir.
  const sinMarcar = rows.reduce((acc, r) => acc + r.marks.filter((m, di) => m === null && days[di].hasClass).length, 0);

  return { month, year, monthNo, monthName: MESES[monthNo - 1], days, weeks, diasConLista, diasHabiles: habiles, rows, perDay, summary, sinMarcar };
}
