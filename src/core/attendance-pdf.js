/**
 * Dibuja el «Registro de asistencia» mensual en PDF (Carta horizontal, listo para imprimir).
 * Réplica del formato del docente: encabezado con datos del plantel, cuadrícula estudiantes × días del mes
 * agrupada por semanas, columnas de totales por estudiante, totales por día y resumen del mes.
 *
 * Puro: recibe el modelo de `buildMonthlyRegister` y devuelve los bytes del PDF.
 */
import { PdfDocument, fitSize, fitText, textWidth } from './pdf.js';
import { monthLabel } from './attendance-report.js';
import { ESTADOS } from './domain.js';

/* ---------- Medidas (puntos) ---------- */
const PAGE_W = 792; // Carta horizontal: 11" × 8,5"
const PAGE_H = 612;
const MARGIN_X = 22;
const TOP = 20;
const ROWS_PER_PAGE = 35; // como el formato original (35 filas numeradas)
const ROW_H = 11.4;
const HEAD = { month: 18, week: 12, letter: 12, number: 12 };
const HEAD_H = HEAD.month + HEAD.week + HEAD.letter + HEAD.number;
const NO_W = 16;
const NAME_W = 160;
const STAT_W = [24, 24, 24, 26, 26]; // asistencia, inasistencia, justificaciones, % asist., % inasist.
const TABLE_W = PAGE_W - MARGIN_X * 2;
const DAYS_W = TABLE_W - NO_W - NAME_W - STAT_W.reduce((a, b) => a + b, 0);
const FOOT_ROW_H = 11.5;
const SUMMARY_H = 15;

/* ---------- Colores del formato original ---------- */
const C = {
  peach: '#F8CBAD',
  month: '#FFFFAF',
  head: '#ADF0FC',
  green: '#CCEAC4',
  pink: '#F4BABD',
  justified: '#FFCDFD',
  noClass: '#E3E3E3',
  grid: '#6B6B6B',
  ink: '#000000',
  muted: '#555555',
  okMark: '#2E7D32',
  badMark: '#C62828',
};

const pct = (ratio) => `${Math.round(ratio * 100)}%`;
const decimal = (n, digits = 1) => n.toFixed(digits).replace('.', ',');
const shortDate = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

function drawCheck(page, cx, cy, s) {
  page.path(
    [
      [cx - s, cy + 0.1 * s],
      [cx - 0.35 * s, cy + 0.75 * s],
      [cx + s, cy - 0.75 * s],
    ],
    { stroke: C.okMark, lineWidth: 1 },
  );
}

function drawCross(page, cx, cy, s) {
  const k = s * 0.7;
  page.line(cx - k, cy - k, cx + k, cy + k, { stroke: C.badMark, lineWidth: 1 });
  page.line(cx + k, cy - k, cx - k, cy + k, { stroke: C.badMark, lineWidth: 1 });
}

/**
 * Rótulo (alineado a la derecha dentro de `labelW`) + caja con el valor. Devuelve el x del borde derecho de la caja.
 * Es el formato de los campos del encabezado: Escuela, Docente, Grado…
 */
function field(page, label, value, x, y, boxW, labelW = textWidth(label, 7.5, true)) {
  page.text(label, x + labelW, y + 5.5, { size: 7.5, bold: true, align: 'right' });
  const bx = x + labelW + 4;
  page.rect(bx, y, boxW, 11, { stroke: C.ink, lineWidth: 0.8 });
  page.text(fitText(value, 8, true, boxW - 6), bx + boxW / 2, y + 5.5, { size: 8, bold: true, align: 'center' });
  return bx + boxW;
}

function drawLegend(page, x, y, w) {
  const h = 46;
  page.rect(x, y, w, h, { stroke: C.ink, lineWidth: 0.8 });
  page.text('Leyenda', x + w / 2, y + 6, { size: 7, bold: true, align: 'center' });
  const items = [
    { label: 'Asistió', draw: (cx, cy) => drawCheck(page, cx, cy, 2.6) },
    { label: 'Inasistencia', draw: (cx, cy) => drawCross(page, cx, cy, 2.6) },
    { label: 'Justificación', draw: (cx, cy) => page.text('J', cx, cy, { size: 6.5, bold: true, align: 'center' }), fill: C.justified },
    { label: 'Sin lista ese día', fill: C.noClass },
  ];
  items.forEach((it, i) => {
    const cy = y + 14 + i * 8.8;
    const bx = x + 8;
    page.rect(bx, cy - 3.6, 10, 7.2, { fill: it.fill, stroke: C.grid, lineWidth: 0.4 });
    it.draw?.(bx + 5, cy);
    page.text(it.label, bx + 15, cy, { size: 6.5 });
  });
}

function drawPage(page, reg, info, rows, pageNo, pageCount) {
  const x0 = MARGIN_X;
  const days = reg.days;
  const total = days.length;
  const dayW = DAYS_W / total;
  const dayX = (i) => x0 + NO_W + NAME_W + i * dayW; // borde izquierdo del día i (0-based)
  const statX0 = x0 + NO_W + NAME_W + DAYS_W;
  const statEdges = STAT_W.reduce((acc, w) => [...acc, acc[acc.length - 1] + w], [statX0]);
  const right = statEdges[statEdges.length - 1];

  /* Encabezado */
  page.text('Registro de asistencia', PAGE_W / 2, TOP + 6, { size: 12, bold: true, align: 'center' });
  page.text(shortDate(info.generatedAt), PAGE_W - MARGIN_X, TOP + 4, { size: 7, align: 'right', color: C.muted });

  const labelW = textWidth('Docente:', 7.5, true); // el rótulo más largo: alinea las cajas
  const y1 = TOP + 18;
  field(page, 'Escuela:', info.escuela, x0, y1, 300, labelW);
  field(page, 'Docente:', info.docente, x0, y1 + 14, 300, labelW);
  let fx = field(page, 'Grado:', info.grado, x0, y1 + 28, 34, labelW);
  fx = field(page, 'Sección:', info.seccion, fx + 10, y1 + 28, 34);
  fx = field(page, 'Año escolar:', info.anio, fx + 10, y1 + 28, 62);
  field(page, 'Días hábiles:', String(reg.diasHabiles), fx + 10, y1 + 28, 28);
  drawLegend(page, right - 150, y1 - 8, 150);

  /* Cuadrícula */
  const top = y1 + 48;
  const bodyTop = top + HEAD_H;
  const bodyBottom = bodyTop + rows.length * ROW_H;
  const yMonth = top;
  const yWeek = yMonth + HEAD.month;
  const yLetter = yWeek + HEAD.week;
  const yNumber = yLetter + HEAD.letter;

  // Rellenos del encabezado
  page.rect(x0, top, NO_W, HEAD_H, { fill: C.peach });
  page.rect(x0 + NO_W, top, NAME_W, HEAD_H, { fill: C.peach });
  page.rect(dayX(0), yMonth, DAYS_W, HEAD.month, { fill: C.month });
  page.rect(dayX(0), yWeek, DAYS_W, HEAD.week + HEAD.letter + HEAD.number, { fill: C.head });
  STAT_W.forEach((w, i) => page.rect(statEdges[i], top, w, HEAD_H, { fill: i === 4 ? C.pink : C.green }));

  // Días sin lista (fines de semana, feriados): se sombrean en todo el cuerpo
  days.forEach((d, i) => {
    if (!d.hasClass && rows.length) page.rect(dayX(i), bodyTop, dayW, rows.length * ROW_H, { fill: C.noClass });
  });
  // Filas
  rows.forEach((r, ri) => {
    const cy = bodyTop + ri * ROW_H + ROW_H / 2;
    page.text(String(r.index), x0 + NO_W / 2, cy, { size: 6.5, bold: true, align: 'center' });
    const nameSize = fitSize(r.name, true, NAME_W - 6, 7, 5);
    page.text(fitText(r.name, nameSize, true, NAME_W - 6), x0 + NO_W + 3, cy, { size: nameSize, bold: true });
    r.marks.forEach((m, di) => {
      const cx = dayX(di) + dayW / 2;
      if (m === ESTADOS.PRESENTE) drawCheck(page, cx, cy, Math.min(dayW, ROW_H) * 0.28);
      else if (m === ESTADOS.AUSENTE) drawCross(page, cx, cy, Math.min(dayW, ROW_H) * 0.28);
      else if (m === ESTADOS.JUSTIFICADA) {
        page.rect(dayX(di), bodyTop + ri * ROW_H, dayW, ROW_H, { fill: C.justified });
        page.text('J', cx, cy, { size: 7, bold: true, align: 'center' });
      }
    });
    const stats = [r.asistencia, r.inasistencia, r.justificaciones, pct(r.pctAsistencia), pct(r.pctInasistencia)];
    stats.forEach((v, i) => {
      page.rect(statEdges[i], bodyTop + ri * ROW_H, STAT_W[i], ROW_H, { fill: i === 4 ? C.pink : C.green });
      page.text(String(v), statEdges[i] + STAT_W[i] / 2, cy, { size: 7, bold: true, align: 'center' });
    });
  });

  // Textos del encabezado
  page.text('N.º DE LISTA', x0 + NO_W / 2, top + HEAD_H / 2, { size: fitSize('N.º DE LISTA', true, HEAD_H - 6, 6, 4), bold: true, align: 'center', rotate: 90 });
  page.text('Nombre del alumno (a)', x0 + NO_W + NAME_W / 2, top + HEAD_H / 2, { size: 9, bold: true, align: 'center' });
  page.text(`${reg.monthName} ${reg.year}`, dayX(0) + DAYS_W / 2, yMonth + HEAD.month / 2, { size: 11, bold: true, align: 'center' });
  reg.weeks.forEach((w) => {
    const spanW = (w.to - w.from + 1) * dayW;
    const label = [`SEMANA ${w.n}`, `SEM. ${w.n}`, `S${w.n}`].find((t) => textWidth(t, 6.5, true) <= spanW - 3) ?? `${w.n}`;
    page.text(label, dayX(w.from - 1) + spanW / 2, yWeek + HEAD.week / 2, { size: 6.5, bold: true, align: 'center' });
  });
  days.forEach((d, i) => {
    page.text(d.letter, dayX(i) + dayW / 2, yLetter + HEAD.letter / 2, { size: 6.5, bold: true, align: 'center' });
    page.text(String(d.n), dayX(i) + dayW / 2, yNumber + HEAD.number / 2, { size: 6.5, bold: true, align: 'center' });
  });
  ['ASISTENCIA', 'INASISTENCIA', 'JUSTIFICACIONES', '% ASISTENCIA', '% INASISTENCIA'].forEach((label, i) => {
    page.text(label, statEdges[i] + STAT_W[i] / 2, top + HEAD_H / 2, { size: fitSize(label, true, HEAD_H - 6, 6, 4), bold: true, align: 'center', rotate: 90 });
  });

  // Líneas de la cuadrícula
  const grid = { stroke: C.grid, lineWidth: 0.35 };
  const heavy = { stroke: C.ink, lineWidth: 0.9 };
  page.line(dayX(0), yWeek, dayX(total), yWeek, grid);
  page.line(dayX(0), yLetter, dayX(total), yLetter, grid);
  page.line(dayX(0), yNumber, dayX(total), yNumber, grid);
  page.line(x0, bodyTop, right, bodyTop, heavy);
  for (let ri = 1; ri < rows.length; ri++) page.line(x0, bodyTop + ri * ROW_H, right, bodyTop + ri * ROW_H, grid);
  const weekStarts = new Set(reg.weeks.map((w) => w.from - 1));
  for (let i = 1; i < total; i++) {
    const startsWeek = weekStarts.has(i);
    page.line(dayX(i), startsWeek ? yWeek : yLetter, dayX(i), bodyBottom, startsWeek ? { stroke: C.ink, lineWidth: 0.6 } : grid);
  }
  page.line(x0 + NO_W, top, x0 + NO_W, bodyBottom, grid);
  [dayX(0), ...statEdges.slice(0, -1)].forEach((x) => page.line(x, top, x, bodyBottom, heavy));
  STAT_W.slice(0, -1).forEach((_, i) => page.line(statEdges[i + 1], top, statEdges[i + 1], bodyBottom, grid));
  page.rect(x0, top, right - x0, bodyBottom - top, { stroke: C.ink, lineWidth: 0.9 });

  /* Totales por día y resumen (solo en la última página) */
  let end = bodyBottom;
  if (pageNo === pageCount) {
    const footers = [
      { label: 'ASISTENCIA', values: reg.perDay.asistencia },
      { label: 'INASISTENCIA', values: reg.perDay.inasistencia },
    ];
    const fw = NO_W + NAME_W + DAYS_W;
    footers.forEach((f, k) => {
      const y = bodyBottom + k * FOOT_ROW_H;
      page.rect(x0, y, fw, FOOT_ROW_H, { fill: C.green });
      days.forEach((d, i) => {
        if (!d.hasClass) page.rect(dayX(i), y, dayW, FOOT_ROW_H, { fill: C.noClass });
        else page.text(String(f.values[i]), dayX(i) + dayW / 2, y + FOOT_ROW_H / 2, { size: 7, bold: true, align: 'center' });
      });
      page.text(f.label, dayX(0) - 4, y + FOOT_ROW_H / 2, { size: 7, bold: true, align: 'right' });
      page.line(x0, y, x0 + fw, y, grid);
      days.forEach((_, i) => i > 0 && page.line(dayX(i), y, dayX(i), y + FOOT_ROW_H, grid));
      page.line(dayX(0), y, dayX(0), y + FOOT_ROW_H, grid);
    });
    page.rect(x0, bodyBottom, fw, FOOT_ROW_H * footers.length, { stroke: C.ink, lineWidth: 0.9 });
    end = bodyBottom + FOOT_ROW_H * footers.length;

    const s = reg.summary;
    const cells = [
      { label: 'a. TOTAL DE ASISTENCIA', value: String(s.totalAsistencia), fill: C.green },
      { label: 'b. PORCENTAJE DE ASISTENCIA', value: `${decimal(s.pctAsistencia)}%`, fill: C.green },
      { label: 'c. MEDIA O PROMEDIO', value: decimal(s.media), fill: C.green },
      { label: 'd. TOTAL DE INASISTENCIA', value: String(s.totalInasistencia), fill: C.pink },
    ];
    const cw = (right - x0) / cells.length;
    const sy = end + 6;
    cells.forEach((c, i) => {
      const cx = x0 + i * cw;
      page.rect(cx, sy, cw, SUMMARY_H, { fill: c.fill, stroke: C.ink, lineWidth: 0.9 });
      page.text(c.label, cx + 5, sy + SUMMARY_H / 2, { size: 6.5, bold: true });
      page.text(c.value, cx + cw - 5, sy + SUMMARY_H / 2, { size: 8.5, bold: true, align: 'right' });
    });
    end = sy + SUMMARY_H;
  }

  /* Pie de página */
  page.text('Generado con PeakNote', x0, PAGE_H - 14, { size: 6, color: C.muted });
  if (pageCount > 1) page.text(`Página ${pageNo} de ${pageCount}`, right, PAGE_H - 14, { size: 6, color: C.muted, align: 'right' });
  return end;
}

/**
 * @param {ReturnType<import('./attendance-report.js').buildMonthlyRegister>} reg
 * @param {{ escuela: string, docente: string, grado: string, seccion: string, anio: string, generatedAt?: Date }} info
 * @returns {Uint8Array}
 */
export function renderAttendanceRegister(reg, info) {
  const generatedAt = info.generatedAt ?? new Date();
  const data = { ...info, generatedAt };
  const doc = new PdfDocument({
    title: `Registro de asistencia · ${monthLabel(reg.month)} · ${info.grado} ${info.seccion}`.trim(),
    author: info.docente,
    subject: `${info.escuela} · Año escolar ${info.anio}`,
    created: generatedAt,
  });
  const chunks = [];
  for (let i = 0; i < reg.rows.length; i += ROWS_PER_PAGE) chunks.push(reg.rows.slice(i, i + ROWS_PER_PAGE));
  if (!chunks.length) chunks.push([]);
  chunks.forEach((rows, i) => drawPage(doc.addPage(PAGE_W, PAGE_H), reg, data, rows, i + 1, chunks.length));
  return doc.build();
}
