// Fecha LOCAL (no UTC): evita que de noche aparezca "mañana".
export const hoyLocal = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

const isoDe = (dt) =>
  dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');

export const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDe(new Date(y, m - 1, d + n));
};

export const diasHasta = (iso) => {
  if (!iso) return null;
  const a = new Date(iso + 'T00:00:00');
  const b = new Date(hoyLocal() + 'T00:00:00');
  return Math.round((a - b) / 864e5);
};

export const fmtFecha = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtFechaHora = (ts) => {
  if (!ts) return '—';
  const d = new Date(ts);
  return fmtFecha(isoDe(d)) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
export const money = (n) => Number(n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
export const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const vacioNull = (v) => (v === '' || v === undefined ? null : v);

export const TIPOS_SERVICIO = [
  'Mantenimiento Preventivo',
  'Mantenimiento Correctivo',
  'Calibración',
  'Instalación',
  'Inspección / Diagnóstico',
  'Capacitación',
];
export const PRIORIDADES = ['Baja', 'Media', 'Alta', 'Urgente'];
export const ESTADOS_ORDEN = ['Abierta', 'En proceso', 'En espera', 'Cerrada', 'Cancelada'];
export const ABIERTAS = ['Abierta', 'En proceso', 'En espera'];
export const ESTADOS_EQUIPO = ['Funcionando', 'En reparación', 'En observación', 'Fuera de Servicio', 'Dado de Baja'];
export const TIPOS_CLIENTE = ['Hospital', 'Clínica', 'Laboratorio', 'Consultorio', 'Gobierno', 'Otro'];
export const RIESGOS = ['Bajo', 'Medio', 'Alto'];

export const kindOrden = (e) =>
  ({ Abierta: 'warn', 'En proceso': 'info', 'En espera': 'muted', Cerrada: 'ok', Cancelada: 'muted' }[e] || 'muted');
export const kindPrioridad = (p) => ({ Baja: 'muted', Media: 'info', Alta: 'warn', Urgente: 'bad' }[p] || 'muted');
export const kindEquipo = (e) =>
  ({ Funcionando: 'ok', 'En reparación': 'warn', 'En observación': 'info', 'Fuera de Servicio': 'bad', 'Dado de Baja': 'muted' }[e] || 'muted');

export const errMsg = (e) => {
  if (!e) return 'Error desconocido';
  if (e.code === '23503') return 'No se puede eliminar: tiene registros relacionados. Mejor márcalo como Inactivo.';
  if (e.code === '23505') return 'Ya existe un registro con ese dato (duplicado).';
  if (e.code === '42501' || /row-level security/i.test(e.message || '')) return 'No tienes permiso para hacer esto.';
  return e.message || String(e);
};

export function descargar(nombre, contenido, mime = 'application/json') {
  const blob = new Blob([contenido], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Reduce fotos de la cámara (3-8 MB) a ~150-300 KB antes de subirlas.
export function comprimirImagen(file, max = 1280, calidad = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen'))), 'image/jpeg', calidad);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagen no válida'));
    };
    img.src = url;
  });
}
