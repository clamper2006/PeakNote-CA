# Changelog

## 2.0.0 · V2

### Añadido
- **Registro de asistencia mensual en PDF** (Documentos → *Crear PDF*). Réplica del formato del docente (hoja «Noviembre» de `3_Registro_de_asistencia_noviembre.xlsx`): encabezado con plantel/docente/grado/sección/año/días hábiles, leyenda, cuadrícula por semanas (D L M X J V S), totales por estudiante y por día, y resumen a–d. Carta horizontal, 35 estudiantes por página.
- Escritor de PDF propio sin dependencias (`src/core/pdf.js`) con métricas reales de Helvetica; funciona sin conexión.
- `src/core/file-out.js`: entrega de archivos compartida (hoja de compartir en móvil, descarga en PC, abrir en pestaña).
- 22 pruebas nuevas (sesión, PDF, modelo del registro): 38 en total.

### Cambiado
- **Sesión persistente por dispositivo:** ya no se pide la contraseña cada vez que se abre la app; solo tras *Cerrar sesión*. Se guarda en `localStorage`, asociada a la cuenta (usuario + fecha de creación). Cerrar sesión en una pestaña bloquea las demás.
- El respaldo usa `deliverFile` (mismo comportamiento que antes).
- `.dialog-foot` admite varios botones en pantallas estrechas (`flex-wrap`).
- Versión del service worker `2.0.0`.

### Pendiente / por decidir (ver entrevista)
- Columnas y filas del Excel que dependen de datos que PeakNote no tiene: **retardos (R)**, **varones/hembras**, hoja *Estadística* (edades, ingresos, egresos), logo de la institución.
- Demás formatos (escala de estimación, lista de cotejo, rúbricas, promedios, registro final, evaluaciones/exámenes, relación de inasistencia).

## 1.0.0 · V1
Primera versión: cuenta local, matrícula, asistencia, evaluación por literal, documentos en pantalla, respaldo, offline.
