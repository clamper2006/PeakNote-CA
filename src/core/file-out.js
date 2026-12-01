/** Entrega de archivos al usuario: hoja de compartir en el móvil, descarga en PC. Sin dependencias. */

/**
 * Comparte el archivo (pantallas táctiles con soporte) o lo descarga.
 * @param {File} file
 * @param {{ title?: string }} [opts]
 * @returns {Promise<'shared'|'downloaded'|'cancelled'>}
 */
export async function deliverFile(file, { title } = {}) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: title ?? file.name });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
      // Cualquier otro fallo al compartir: se cae a la descarga normal.
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/**
 * Abre el archivo en una pestaña nueva (visor del navegador). Debe llamarse dentro de un gesto del usuario.
 * @returns {boolean} false si el navegador bloqueó la ventana.
 */
export function openFile(file) {
  const url = URL.createObjectURL(file);
  const win = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return win !== null;
}
