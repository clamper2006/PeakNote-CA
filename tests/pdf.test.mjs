import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PdfDocument, fitSize, fitText, textWidth, toWinAnsi } from '../src/core/pdf.js';

const decode = (bytes) => new TextDecoder('latin1').decode(bytes);

test('WinAnsi: acentos, eñes y signos; lo imposible se degrada', () => {
  assert.deepEqual(toWinAnsi('Ñá¿'), [0xd1, 0xe1, 0xbf]);
  assert.deepEqual(toWinAnsi('€…'), [0x80, 0x85]);
  assert.deepEqual(toWinAnsi('ćz'), [0x63, 0x7a], 'letra con diacrítico fuera de WinAnsi → letra base');
  assert.deepEqual(toWinAnsi('✓'), [0x3f], 'sin equivalente → «?»');
  assert.deepEqual(toWinAnsi('a\tb\n'), [0x61, 0x20, 0x62, 0x20], 'controles → espacio');
});

test('medidas con las métricas reales de Helvetica', () => {
  assert.equal(textWidth('A', 10), 6.67);
  assert.equal(textWidth('A', 10, true), 7.22);
  assert.equal(textWidth('AW', 10), 6.67 + 9.44);
  assert.equal(textWidth('', 10), 0);
});

test('fitText recorta con puntos suspensivos y fitSize reduce la fuente', () => {
  const long = 'HERRERA ARNÁEZ JHULIANHER COROMOTO GABRIEL ALEJANDRO';
  const cut = fitText(long, 7, true, 100);
  assert.ok(cut.endsWith('…'));
  assert.ok(textWidth(cut, 7, true) <= 100);
  assert.equal(fitText('Ana', 7, true, 100), 'Ana');
  const size = fitSize(long, true, 100, 7, 5);
  assert.ok(size < 7 && size >= 5);
});

test('el PDF es válido: cabecera, xref con offsets correctos, longitudes y solo ASCII', () => {
  const doc = new PdfDocument({ title: 'Título con ñ', author: 'César', created: new Date('2026-11-30T12:00:00Z') });
  doc.addPage(792, 612).rect(10, 10, 100, 20, { fill: '#ccddee', stroke: '#000000' }).text('Hola (mundo) \\ ñandú', 20, 20, { size: 9, bold: true });
  doc.addPage(792, 612).text('Pág 2', 50, 50);
  const bytes = doc.build();
  assert.ok(bytes.every((b) => b < 128), 'archivo ASCII puro');
  const text = decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  assert.match(text, /\/Count 2/);

  // Cada entrada del xref apunta exactamente al «N 0 obj» correspondiente.
  const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(text)[1]);
  assert.ok(text.slice(xrefAt).startsWith('xref\n'));
  const entries = text.slice(xrefAt).split('\n').filter((l) => /^\d{10} \d{5} [nf] ?$/.test(l));
  assert.ok(entries.length >= 8);
  entries.slice(1).forEach((line, i) => {
    const offset = Number(line.slice(0, 10));
    assert.ok(text.slice(offset).startsWith(`${i + 1} 0 obj`), `objeto ${i + 1} en su offset`);
  });
  // /Length coincide con el contenido real de cada flujo.
  for (const m of text.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)) assert.equal(Number(m[1]), m[2].length);
  // Escapes de paréntesis/barra y octal para la ñ y la ú.
  assert.match(text, /\(Hola \\\(mundo\\\) \\\\ \\361and\\372\) Tj/);
});

test('un PDF sin páginas no se puede construir', () => {
  assert.throws(() => new PdfDocument().build());
});

test('colores inválidos fallan en voz alta', () => {
  const page = new PdfDocument().addPage();
  assert.throws(() => page.rect(0, 0, 1, 1, { fill: 'rojo' }));
});
