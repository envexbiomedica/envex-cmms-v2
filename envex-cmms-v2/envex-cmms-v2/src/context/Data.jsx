import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './Auth.jsx';

const DataCtx = createContext(null);
export const useData = () => useContext(DataCtx);

// Columnas de órdenes SIN la imagen de la firma (pesa mucho); la firma se pide solo al abrir la orden.
export const ORD_COLS =
  'id,uid,cliente_id,equipo_id,especialista_id,prioridad,estado,tipo_servicio,fecha_solicitud,fecha_programada,fecha_cierre,estado_equipo,problema,causa,trabajo,observaciones,motivo_cancel,refacciones,pruebas,hora_inicio,hora_fin,condicion_final,calibracion,fotos,firma_esp_nombre,firma_esp_fecha,firma_cli_nombre,firma_cli_fecha,cotizacion_id,creado_por,created_at,updated_at';

const SPEC = {
  clientes: { order: ['nombre', true] },
  equipos: { order: ['id', true] },
  ordenes: { order: ['created_at', false], cols: ORD_COLS },
  proveedores: { order: ['nombre', true] },
  eventos: { order: ['fecha', true] },
  notificaciones: { order: ['created_at', false] },
  lecturas: {},
  profiles: { order: ['nombre', true] },
  cotizaciones: { order: ['created_at', false], admin: true },
  ordenes_admin: { admin: true },
};
const EMPTY = Object.fromEntries(Object.keys(SPEC).map((k) => [k, []]));

export function DataProvider({ children }) {
  const { profile, isAdmin } = useAuth();
  const [d, setD] = useState(EMPTY);
  const [config, setConfig] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const timers = useRef({});

  const loadTable = useCallback(
    async (t) => {
      const s = SPEC[t];
      if (!s || (s.admin && !isAdmin)) return;
      let q = supabase.from(t).select(s.cols || '*');
      if (s.order) q = q.order(s.order[0], { ascending: s.order[1] });
      const { data, error: err } = await q.range(0, 4999);
      if (err) { setError(err.message); return; }
      setD((prev) => ({ ...prev, [t]: data || [] }));
    },
    [isAdmin]
  );

  const loadConfig = useCallback(async () => {
    const { data } = await supabase.from('config').select('*').eq('id', 1).maybeSingle();
    setConfig(data || null);
  }, []);

  const loadAll = useCallback(async () => {
    setError('');
    await Promise.all([...Object.keys(SPEC).map(loadTable), loadConfig()]);
    setReady(true);
  }, [loadTable, loadConfig]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Tiempo real: cuando alguien guarda algo, recargamos solo esa tabla (con pausa de 400 ms).
  useEffect(() => {
    const programar = (t) => {
      if (t === 'config') { loadConfig(); return; }
      if (!SPEC[t]) return;
      clearTimeout(timers.current[t]);
      timers.current[t] = setTimeout(() => loadTable(t), 400);
    };
    const ch = supabase
      .channel('cmms-cambios')
      .on('postgres_changes', { event: '*', schema: 'public' }, (p) => programar(p.table))
      .subscribe();
    const alVolver = () => { if (document.visibilityState === 'visible') loadAll(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', loadAll);
    return () => {
      supabase.removeChannel(ch);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', loadAll);
      Object.values(timers.current).forEach(clearTimeout);
    };
  }, [loadTable, loadConfig, loadAll]);

  // Guardar: si hay id actualiza, si no inserta. Lanza el error para que la pantalla lo muestre.
  const save = useCallback(
    async (table, values, id, cols = '*') => {
      const q = id ? supabase.from(table).update(values).eq('id', id) : supabase.from(table).insert(values);
      const { data, error: err } = await q.select(cols).single();
      if (err) throw err;
      loadTable(table);
      return data;
    },
    [loadTable]
  );

  const remove = useCallback(
    async (table, id) => {
      const { error: err } = await supabase.from(table).delete().eq('id', id);
      if (err) throw err;
      loadTable(table);
    },
    [loadTable]
  );

  const saveConfig = useCallback(
    async (values) => {
      const { error: err } = await supabase.from('config').update(values).eq('id', 1);
      if (err) throw err;
      await loadConfig();
    },
    [loadConfig]
  );

  const maps = useMemo(() => {
    const m = (arr, k = 'id') => Object.fromEntries(arr.map((x) => [x[k], x]));
    return {
      clienteMap: m(d.clientes),
      equipoMap: m(d.equipos),
      perfilMap: m(d.profiles),
      costoMap: m(d.ordenes_admin, 'orden_id'),
    };
  }, [d]);

  const value = useMemo(
    () => ({
      d, config, ready, error, reload: loadAll, save, remove, saveConfig, loadTable,
      ...maps,
      ingeniero: (id) => maps.perfilMap[id]?.nombre || '—',
      cliente: (id) => maps.clienteMap[id]?.nombre || '—',
      equipoTxt: (id) => {
        const e = maps.equipoMap[id];
        return e ? `${e.marca} ${e.modelo}` : '—';
      },
      me: profile,
    }),
    [d, config, ready, error, loadAll, save, remove, saveConfig, loadTable, maps, profile]
  );

  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
