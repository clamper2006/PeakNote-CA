/** Diálogo «Registro de asistencia en PDF»: elegir mes, ajustar días hábiles y descargar/compartir/abrir el PDF. */
import { h, field, button, modal, toast } from '../core/dom.js';
import { repo } from '../core/db.js';
import { compareStudents, todayISO } from '../core/domain.js';
import { buildMonthlyRegister, monthLabel, monthOf, monthsWithRecords, pdfFileName } from '../core/attendance-report.js';
import { renderAttendanceRegister } from '../core/attendance-pdf.js';
import { deliverFile, openFile } from '../core/file-out.js';

const MAX_DIAS = 31;

/**
 * @param {{ grade: object, account: { profile?: object } }} ctx
 */
export async function openAttendanceExport(ctx) {
  const grade = ctx.grade;
  const students = (await repo.students.listByGrade(grade.id)).sort(compareStudents);
  const records = await repo.attendance.listFor(students.map((s) => s.id));
  if (!records.length) return toast('Aún no has pasado lista. Registra la asistencia y vuelve a intentarlo.', { kind: 'info', timeout: 5000 });

  const profile = ctx.account.profile ?? {};
  const months = monthsWithRecords(records);
  const current = monthOf(todayISO());

  const mes = field({ label: 'Mes', select: months.map((m) => ({ value: m, label: monthLabel(m) })), value: months.includes(current) ? current : months[0] });
  const dias = field({ label: 'Días hábiles del mes', type: 'number', min: 1, max: MAX_DIAS, step: 1, inputmode: 'numeric' });
  const info = h('p', { class: 'fineprint', 'aria-live': 'polite' });
  const formErr = h('p', { class: 'field-error', role: 'alert' });

  const model = (diasHabiles) => buildMonthlyRegister({ month: mes.value, students, records, diasHabiles });
  const base = () => model(undefined);

  /** Al cambiar de mes se propone el valor calculado (días con lista pasada) y se avisa de casillas vacías. */
  const refresh = () => {
    const reg = base();
    dias.input.value = reg.diasConLista;
    dias.setError('');
    formErr.textContent = '';
    const vacias = reg.sinMarcar ? ` Hay ${reg.sinMarcar} ${reg.sinMarcar === 1 ? 'casilla sin marcar' : 'casillas sin marcar'} en esos días; saldrán en blanco.` : '';
    info.textContent = `Días con lista pasada: ${reg.diasConLista}. Si tu mes tuvo más días de clase, cámbialo.${vacias}`;
  };

  /** Valida y devuelve el archivo PDF, o null si hay algo que corregir. */
  const build = () => {
    const minimo = base().diasConLista;
    const n = Number(dias.value);
    if (!Number.isInteger(n) || n < minimo || n > MAX_DIAS) {
      dias.setError(`Escribe un número entero entre ${minimo} (días con lista) y ${MAX_DIAS}.`);
      return null;
    }
    const bytes = renderAttendanceRegister(model(n), {
      escuela: profile.plantel ?? '',
      docente: profile.nombre ?? '',
      grado: grade.grado,
      seccion: grade.seccion,
      anio: grade.anio,
    });
    return new File([bytes], pdfFileName(grade, mes.value), { type: 'application/pdf' });
  };

  const download = async () => {
    const file = build();
    if (!file) return;
    try {
      const result = await deliverFile(file, { title: 'Registro de asistencia' });
      if (result === 'cancelled') return;
      toast('Registro de asistencia listo.', { kind: 'success' });
      m.close();
    } catch (err) {
      console.error(err);
      formErr.textContent = 'No se pudo crear el PDF en este dispositivo.';
    }
  };

  const open = () => {
    const file = build();
    if (!file) return;
    if (openFile(file)) m.close();
    else formErr.textContent = 'Tu navegador bloqueó la ventana nueva. Usa «Descargar PDF».';
  };

  mes.input.addEventListener('change', refresh);
  const m = modal({
    title: 'Registro de asistencia (PDF)',
    content: h(
      'form',
      {
        class: 'form',
        novalidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          download();
        },
      },
      h('p', { class: 'dialog-text' }, `${grade.grado} ${grade.seccion} · ${grade.anio}. Formato mensual listo para imprimir en Carta horizontal.`),
      mes.el,
      dias.el,
      info,
      formErr,
      h('button', { type: 'submit', hidden: true }),
    ),
    footer: [button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), button({ label: 'Abrir', icon: 'file', variant: 'secondary', onClick: open }), button({ label: 'Descargar PDF', icon: 'download', variant: 'primary', onClick: download })],
  });
  refresh();
}
