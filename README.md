# PeakNote PWA · V2

Asistencia, calificaciones por literal (A–E), matrícula y **registro de asistencia en PDF** para docentes de primaria (Venezuela).
PWA **offline**, datos **solo en el dispositivo**, sin dependencias de ejecución ni paso de compilación.

## Probarla en 1 minuto

```bash
node tools/serve.mjs        # http://localhost:5173  (Node 20+)
```

Abre `http://localhost:5173` en Chrome/Edge/Safari. Para instalarla: menú del navegador → *Instalar aplicación*.

**En el celular** necesitas **HTTPS** (el service worker y las contraseñas seguras no funcionan en `http://192.168…`).
Lo más rápido: sube esta carpeta tal cual a Netlify Drop, Cloudflare Pages, GitHub Pages o Vercel (es 100 % estática).
También sirve en subcarpetas: todas las rutas son relativas.

## Novedades de la V2

- **Sesión que se recuerda en el dispositivo:** inicias sesión una vez y no se vuelve a pedir la contraseña hasta que pulses *Cerrar sesión*. Vive solo en ese dispositivo (no viaja en los respaldos).
- **Registro de asistencia mensual en PDF** (Documentos → *Crear PDF*): réplica del formato del docente, Carta horizontal, listo para imprimir. Ver más abajo.

## Qué incluye


| Pantalla | Qué hace |
|---|---|
| Bienvenida / Login / Registro | Cuenta local (usuario + contraseña ≥ 6, PBKDF2 con sal). Modal "Crear una cuenta" como en PeakNote. |
| Perfil | Docente, plantel, director(a) (para firmas futuras). |
| Abrir grado | Año escolar, grado, sección + texto de indicadores A–E. Editable después. |
| Matrícula | Agregar/editar/eliminar, **pegar lista**, **importar CSV**, búsqueda sin tildes. Botón verde **+** (identidad PeakNote). |
| Inicio · Hoy | Avance de la lista del día, distribución por literal, "requieren atención". |
| Asistencia | Presente / Ausente / Justificada por fecha. Las justificadas **no** cuentan como inasistencia. |
| Evaluación | Cuadrícula estudiantes × 3 momentos + literal final manual + observaciones. **"Sin evaluar" es un estado propio** (nunca cuenta como bajo). |
| Documentos | **Registro de asistencia mensual en PDF** y lista de calificaciones en pantalla. Boleta y demás formatos: *próximamente*. |
| Ajustes | Perfil, grados (varios), tema oscuro/claro/sistema, contraseña, **respaldo exportar/restaurar**, instalación, almacenamiento protegido, borrar datos. |

**Fuera de alcance por ahora (por decisión del usuario):** calendario escolar/feriados, sincronización y los demás formatos PDF (boleta, matrícula, evaluación).

## Decisiones por defecto tomadas (cámbialas cuando quieras)

- Login = cuenta local usuario + contraseña; **un docente por instalación**. Es un bloqueo local, **no cifrado**; no hay recuperación de contraseña (para eso existe el respaldo).
- La sesión vive en `localStorage` del dispositivo y se mantiene hasta *Cerrar sesión* (o borrar/restaurar datos). Se asocia a la cuenta (usuario + fecha de creación), así que restaurar un respaldo o recrear la cuenta exige iniciar sesión de nuevo. No es cifrado: quien tenga el dispositivo desbloqueado entra.
- Matrícula: apellidos, nombres y cédula escolar (opcional). Duplicados por cédula, o por nombre exacto si no hay cédula.
- Un texto de indicador por grado (A–E). Observación libre por niño **y por momento**.
- "Requieren atención" = literal **D o E** en el último momento con evaluaciones (`LITERALES_ATENCION` en `src/core/domain.js`).
- El año escolar arranca en septiembre (`schoolYearOptions`).

## Registro de asistencia en PDF

Documentos → **Crear PDF**: eliges el mes (solo aparecen meses con lista pasada) y los *días hábiles*, y puedes **Descargar** (en el móvil abre la hoja de compartir), o **Abrir** en el visor.

- Casillas por día: ✓ asistió · ✗ inasistencia · **J** justificación (las justificadas **no** cuentan como inasistencia; lo *sin marcar* queda en blanco y no cuenta como nada).
- Por estudiante: asistencia, inasistencia, justificaciones, % asistencia y % inasistencia (sobre los días hábiles, igual que el Excel).
- Por día: total de asistencia e inasistencia. Resumen del mes **a–d** con las definiciones impresas en el formato.
- Semanas de domingo a sábado (`D L M X J V S`), días sin lista sombreados. 35 estudiantes por página; si hay más, continúa en otra página.
- **Días hábiles** = días del mes con lista pasada (no hay calendario escolar); el docente puede subirlo si hubo más días de clase.
- Se genera en el dispositivo con un escritor de PDF propio y sin dependencias (`src/core/pdf.js`, fuentes estándar Helvetica), así que funciona sin conexión.

## Estructura

```
index.html · manifest.webmanifest · sw.js
assets/            WebP optimizados + iconos PWA (192/512/maskable)
src/core/          domain.js (puro) · db.js (IndexedDB + repositorios) · backup-schema.js · crypto.js · session.js · router.js · dom.js · pwa.js · file-out.js
                   attendance-report.js (modelo del registro) · attendance-pdf.js (dibujo) · pdf.js + pdf-fonts.js (escritor PDF)
src/components/    shell (panel lateral 250 px / 300 ms) · literal · student-forms · attendance-export (diálogo del PDF)
src/screens/       una por pantalla (carga perezosa)
src/styles/        tokens.css (fuente única de diseño) · base · components · screens
tests/             node --test  (dominio, importadores, respaldo, sesión, PDF, registro de asistencia, precaché del SW)
tools/             serve.mjs · update-sw.mjs
docs/              PEAKNOTE_CONOCIMIENTO.md (contexto completo del proyecto)
```

## Pruebas

```bash
npm test            # o: node --test      (38 pruebas, sin dependencias)
```

Además se verificó en Chromium (móvil y PC) el flujo completo. En la V2: registro → grado → recargar y abrir otra pestaña **sin que pida contraseña** → cerrar sesión (también bloquea otras pestañas) → login con clave mala/buena → Documentos → **descarga del PDF** (validado con `qpdf` y renderizado con `pdftoppm`).

## Cuando cambies archivos

1. `npm run sw` regenera la lista de precaché de `sw.js`.
2. Sube `VERSION` en `sw.js`. Los usuarios verán el aviso **"Hay una versión nueva · Actualizar"**.

## Nota sobre el stack

La propuesta del archivo de conocimiento era Vite + React + Tailwind + Dexie + Workbox. En el entorno donde se construyó esta V1 **no se podían instalar paquetes**, así que se hizo con **JavaScript moderno nativo** (ES modules, `<dialog>`, View Transitions, IndexedDB, Web Crypto, service worker propio). Resultado: ~125 KB de código + ~440 KB de imágenes e iconos, cero dependencias.
Los repositorios (`repo.*`) y el dominio puro están separados de la UI, así que migrar a React/Vite/Dexie después es directo si se desea.
