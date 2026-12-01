/**
 * Escritor de PDF mínimo y sin dependencias (PDF 1.4, fuentes estándar Helvetica y Helvetica-Bold).
 * Puro: no toca el DOM; devuelve bytes. Se prueba con `node --test`.
 *
 * Coordenadas: origen ARRIBA-izquierda y unidades en puntos (1/72"), como en un diseño de pantalla.
 * El texto se ancla por su centro vertical (ver `PdfPage.text`), que es lo que necesitan las tablas.
 */
import { FIRST_CODE, HELVETICA, HELVETICA_BOLD } from './pdf-fonts.js';

/** Altura de mayúscula de Helvetica (aprox. 0,72 em): sirve para centrar el texto en una celda. */
const CAP_HEIGHT = 0.72;

/* ---------- Texto: codificación WinAnsi y medidas ---------- */

/** Caracteres de WinAnsi fuera de Latin-1 (bytes 0x80–0x9F). */
const WIN_ANSI_EXTRA = new Map(
  Object.entries({
    '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a,
    '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
    '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
  }),
);

const UNKNOWN = 0x3f; // «?»

function codeFor(ch) {
  const cp = ch.codePointAt(0);
  if (cp < 0x20) return 0x20; // tabuladores y saltos de línea → espacio
  if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff)) return cp;
  if (WIN_ANSI_EXTRA.has(ch)) return WIN_ANSI_EXTRA.get(ch);
  // Letra con diacrítico que WinAnsi no tiene (p. ej. «ć»): se degrada a la letra base.
  const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (base !== ch && [...base].length === 1) {
    const b = base.codePointAt(0);
    if ((b >= 0x20 && b <= 0x7e) || (b >= 0xa0 && b <= 0xff)) return b;
  }
  return UNKNOWN;
}

/** Texto → bytes WinAnsi (lo que no existe en la fuente se degrada o pasa a «?»). */
export function toWinAnsi(text) {
  return [...String(text ?? '')].map(codeFor);
}

/** Ancho en puntos de `text` con Helvetica (o Helvetica-Bold) al tamaño dado. */
export function textWidth(text, size, bold = false) {
  const table = bold ? HELVETICA_BOLD : HELVETICA;
  let units = 0;
  for (const code of toWinAnsi(text)) units += table[code - FIRST_CODE] ?? 556;
  return (units * size) / 1000;
}

/** Recorta `text` con «…» para que quepa en `maxWidth`. */
export function fitText(text, size, bold, maxWidth) {
  const s = String(text ?? '');
  if (textWidth(s, size, bold) <= maxWidth) return s;
  const chars = [...s];
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size, bold) > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Mayor tamaño (entre `max` y `min`, en pasos de 0,1 pt) con el que `text` cabe en `maxWidth`. */
export function fitSize(text, bold, maxWidth, max, min) {
  for (let size = max; size > min; size -= 0.1) {
    if (textWidth(text, size, bold) <= maxWidth) return Math.round(size * 10) / 10;
  }
  return min;
}

/* ---------- Serialización ---------- */

const num = (v) => String(+Number(v).toFixed(2));

function color(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Color no válido: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => +(c / 255).toFixed(3)).join(' ');
}

/** Cadena literal PDF en ASCII puro: lo que no es imprimible se escribe en octal. */
function literal(bytes) {
  let s = '';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += `\\${String.fromCharCode(b)}`;
    else if (b >= 0x20 && b <= 0x7e) s += String.fromCharCode(b);
    else s += `\\${b.toString(8).padStart(3, '0')}`;
  }
  return `(${s})`;
}

/** Cadena de texto Unicode PDF (UTF-16BE en hexadecimal) para los metadatos. */
function unicodeString(text) {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return `<${hex}>`;
}

function pdfDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/* ---------- Página ---------- */

export class PdfPage {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.ops = [];
  }

  /** Rectángulo (x, y = esquina superior izquierda). `fill` y/o `stroke` son colores `#rrggbb`. */
  rect(x, y, w, h, { fill, stroke, lineWidth = 0.5 } = {}) {
    if (!fill && !stroke) return this;
    const paint = fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.ops.push(
      'q',
      fill ? `${color(fill)} rg` : null,
      stroke ? `${color(stroke)} RG ${num(lineWidth)} w` : null,
      `${num(x)} ${num(this.height - y - h)} ${num(w)} ${num(h)} re ${paint}`,
      'Q',
    );
    return this;
  }

  /** Línea poligonal abierta con puntas y uniones redondeadas. `points` = [[x, y], …]. */
  path(points, { stroke = '#000000', lineWidth = 0.5 } = {}) {
    if (points.length < 2) return this;
    const [first, ...rest] = points;
    this.ops.push(
      'q',
      `${color(stroke)} RG ${num(lineWidth)} w 1 J 1 j`,
      `${num(first[0])} ${num(this.height - first[1])} m`,
      ...rest.map(([x, y]) => `${num(x)} ${num(this.height - y)} l`),
      'S',
      'Q',
    );
    return this;
  }

  line(x1, y1, x2, y2, opts) {
    return this.path(
      [
        [x1, y1],
        [x2, y2],
      ],
      opts,
    );
  }

  /**
   * Texto de una línea. `(x, y)` es el punto de anclaje: `x` según `align` (left | center | right) a lo largo
   * de la línea de lectura, e `y` el centro vertical de las mayúsculas.
   * `rotate: 90` escribe de abajo hacia arriba (encabezados verticales); entonces `y` es el anclaje a lo largo
   * de la lectura y `x` el centro horizontal de las mayúsculas.
   */
  text(str, x, y, { size = 8, bold = false, color: c = '#000000', align = 'left', rotate = 0 } = {}) {
    const text = String(str ?? '');
    if (!text) return this;
    const shift = align === 'center' ? -textWidth(text, size, bold) / 2 : align === 'right' ? -textWidth(text, size, bold) : 0;
    const font = `/${bold ? 'F2' : 'F1'} ${num(size)} Tf`;
    const show = literal(toWinAnsi(text));
    const half = (CAP_HEIGHT * size) / 2;
    if (rotate === 90) {
      this.ops.push('q', `${color(c)} rg`, `0 1 -1 0 ${num(x + half)} ${num(this.height - y)} cm`, 'BT', font, `${num(shift)} 0 Td`, `${show} Tj`, 'ET', 'Q');
    } else {
      this.ops.push('q', `${color(c)} rg`, 'BT', font, `${num(x + shift)} ${num(this.height - y - half)} Td`, `${show} Tj`, 'ET', 'Q');
    }
    return this;
  }

  content() {
    return this.ops.filter(Boolean).join('\n');
  }
}

/* ---------- Documento ---------- */

export class PdfDocument {
  #pages = [];
  #meta;

  constructor({ title = '', author = '', subject = '', creator = 'PeakNote', created = new Date() } = {}) {
    this.#meta = { title, author, subject, creator, created };
  }

  addPage(width = 612, height = 792) {
    const page = new PdfPage(width, height);
    this.#pages.push(page);
    return page;
  }

  get pageCount() {
    return this.#pages.length;
  }

  /** @returns {Uint8Array} bytes del archivo PDF (ASCII puro). */
  build() {
    if (!this.#pages.length) throw new Error('El PDF necesita al menos una página.');
    const FIRST_PAGE_OBJ = 6;
    const pageObj = (i) => FIRST_PAGE_OBJ + i * 2;
    const total = FIRST_PAGE_OBJ + this.#pages.length * 2; // nº de objetos incluyendo el 0 (libre)

    let out = '%PDF-1.4\n';
    const offsets = new Array(total).fill(0);
    const add = (n, body) => {
      offsets[n] = out.length;
      out += `${n} 0 obj\n${body}\nendobj\n`;
    };

    const { title, author, subject, creator, created } = this.#meta;
    add(1, '<< /Type /Catalog /Pages 2 0 R >>');
    add(2, `<< /Type /Pages /Count ${this.#pages.length} /Kids [${this.#pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] >>`);
    add(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    add(
      5,
      `<< /Title ${unicodeString(title)} /Author ${unicodeString(author)} /Subject ${unicodeString(subject)} /Creator ${unicodeString(creator)} /Producer ${unicodeString('PeakNote')} /CreationDate (${pdfDate(created)}) >>`,
    );
    this.#pages.forEach((page, i) => {
      const stream = page.content();
      add(
        pageObj(i),
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width)} ${num(page.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObj(i) + 1} 0 R >>`,
      );
      add(pageObj(i) + 1, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });

    const xref = out.length;
    out += `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let n = 1; n < total; n++) out += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new TextEncoder().encode(out);
  }
}
