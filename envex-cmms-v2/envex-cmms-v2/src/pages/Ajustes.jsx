import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Upload } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { supabase } from '../lib/supabase.js';
import { Empty, Field, PageHead, useToast } from '../components/UI.jsx';
import { descargar, errMsg, fmtFechaHora, hoyLocal } from '../lib/util.js';

// Orden de restauración: primero lo que no depende de nada
const TABLAS = ['clientes', 'proveedores', 'equipos', 'ordenes', 'ordenes_admin', 'cotizaciones', 'eventos'];

function MiCuenta() {
  const { profile, reloadProfile, session } = useAuth();
  const toast = useToast();
  const [nombre, setNombre] = useState(profile.nombre);
  const [tel, setTel] = useState(profile.telefono);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');

  const guardar = async () => {
    const { error } = await supabase.from('profiles').update({ nombre, telefono: tel }).eq('id', profile.id);
    if (error) return toast(errMsg(error), 'err');
    reloadProfile();
    toast('Datos guardados');
  };
  const cambiarPass = async () => {
    if (p1.length < 8) return toast('La contraseña debe tener al menos 8 caracteres', 'err');
    if (p1 !== p2) return toast('Las contraseñas no coinciden', 'err');
    const { error } = await supabase.auth.updateUser({ password: p1 });
    if (error) return toast(errMsg(error), 'err');
    setP1(''); setP2('');
    toast('Contraseña actualizada');
  };
  return (
    <div className="grid g2">
      <div className="card">
        <h2>Mis datos</h2>
        <Field label="Correo"><input className="input" value={session.user.email} disabled /></Field>
        <Field label="Nombre"><input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Field>
        <Field label="Teléfono"><input className="input" value={tel} onChange={(e) => setTel(e.target.value)} /></Field>
        <button className="btn primary" onClick={guardar}>Guardar</button>
      </div>
      <div className="card">
        <h2>Cambiar contraseña</h2>
        <Field label="Nueva contraseña"><input className="input" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></Field>
        <Field label="Repetir contraseña"><input className="input" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></Field>
        <button className="btn primary" onClick={cambiarPass}>Cambiar contraseña</button>
      </div>
    </div>
  );
}

function Empresa() {
  const { config, saveConfig } = useData();
  const toast = useToast();
  const [f, setF] = useState({ ...config });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async () => {
    try {
      const { id, updated_at, ultimo_respaldo, ...v } = f;
      await saveConfig(v);
      toast('Datos de la empresa guardados');
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h2>Datos de la empresa</h2>
      <p className="muted small">Aparecen en los reportes de servicio y cotizaciones impresos.</p>
      <Field label="Nombre comercial"><input className="input" value={f.nombre_comercial || ''} onChange={set('nombre_comercial')} /></Field>
      <Field label="Razón social"><input className="input" value={f.nombre_fiscal || ''} onChange={set('nombre_fiscal')} /></Field>
      <div className="grid g2">
        <Field label="RFC"><input className="input" value={f.rfc || ''} onChange={set('rfc')} /></Field>
        <Field label="Teléfono"><input className="input" value={f.telefono || ''} onChange={set('telefono')} /></Field>
        <Field label="Correo"><input className="input" value={f.correo || ''} onChange={set('correo')} /></Field>
        <Field label="Ciudad"><input className="input" value={f.ciudad || ''} onChange={set('ciudad')} /></Field>
      </div>
      <Field label="Dirección"><input className="input" value={f.direccion || ''} onChange={set('direccion')} /></Field>
      <button className="btn primary" onClick={guardar}>Guardar</button>
    </div>
  );
}

function Respaldo() {
  const { config, saveConfig, reload } = useData();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const fileRef = useRef(null);

  const exportar = async () => {
    setBusy('exp');
    try {
      const out = { app: 'envex-cmms', version: 2, fecha: new Date().toISOString(), tablas: {} };
      for (const t of [...TABLAS, 'profiles']) {
        const { data, error } = await supabase.from(t).select('*').range(0, 49999);
        if (error) throw error;
        out.tablas[t] = data;
      }
      descargar(`respaldo-envex-${hoyLocal()}.json`, JSON.stringify(out));
      await saveConfig({ ultimo_respaldo: new Date().toISOString() });
      toast('Respaldo descargado. Guárdalo en un lugar seguro (Drive, correo, USB).');
    } catch (e) { toast(errMsg(e), 'err'); }
    setBusy('');
  };

  const restaurar = async (file) => {
    if (!file) return;
    if (!window.confirm('Se agregarán/actualizarán los registros del archivo. No se borra nada de lo que ya existe. ¿Continuar?')) return;
    setBusy('res');
    try {
      const json = JSON.parse(await file.text());
      if (json.app !== 'envex-cmms') throw new Error('Este archivo no es un respaldo de ENVEX CMMS');
      let total = 0;
      for (const t of TABLAS) {
        const filas = json.tablas?.[t] || [];
        const clave = t === 'ordenes_admin' ? 'orden_id' : 'id';
        for (let i = 0; i < filas.length; i += 200) {
          const lote = filas.slice(i, i + 200);
          const { error } = await supabase.from(t).upsert(lote, { onConflict: clave });
          if (error) throw new Error(`${t}: ${error.message}`);
          total += lote.length;
        }
      }
      await supabase.rpc('sync_sequences');
      await reload();
      toast(`Restauración completa: ${total} registros`);
    } catch (e) { toast(errMsg(e), 'err'); }
    setBusy('');
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="grid g2">
      <div className="card">
        <h2>Respaldo completo</h2>
        <p className="muted small">Descarga todo (clientes, equipos, órdenes, cotizaciones…) en un archivo. El plan gratis de Supabase no hace copias automáticas, así que haz esto al menos una vez al mes.</p>
        <p className="small">Último respaldo: <b>{config?.ultimo_respaldo ? fmtFechaHora(config.ultimo_respaldo) : 'nunca'}</b></p>
        <button className="btn primary" onClick={exportar} disabled={!!busy}><Download size={18} /> {busy === 'exp' ? 'Preparando…' : 'Descargar respaldo'}</button>
        <p className="muted small mt">Las fotos de evidencia viven en Supabase Storage y no van dentro de este archivo.</p>
      </div>
      <div className="card">
        <h2>Restaurar respaldo</h2>
        <p className="muted small">Sube un archivo descargado antes. Solo agrega o actualiza registros; no borra nada.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => restaurar(e.target.files?.[0])} />
        <button className="btn" onClick={() => fileRef.current?.click()} disabled={!!busy}><Upload size={18} /> {busy === 'res' ? 'Restaurando…' : 'Elegir archivo…'}</button>
      </div>
    </div>
  );
}

function Bitacora() {
  const { perfilMap } = useData();
  const [filas, setFilas] = useState(null);
  const cargar = async () => {
    const { data } = await supabase.from('audit_log').select('id,tabla,registro_id,accion,usuario_id,created_at').order('created_at', { ascending: false }).limit(200);
    setFilas(data || []);
  };
  if (filas === null) {
    return <div className="card"><button className="btn" onClick={cargar}>Cargar últimos 200 cambios</button></div>;
  }
  return (
    <div className="card flush scroll-x">
      {filas.length === 0 && <Empty>Sin cambios registrados</Empty>}
      <table className="tbl">
        <thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Tabla</th><th>Registro</th></tr></thead>
        <tbody>
          {filas.map((r) => (
            <tr key={r.id}>
              <td>{fmtFechaHora(r.created_at)}</td><td>{perfilMap[r.usuario_id]?.nombre || '—'}</td>
              <td>{{ INSERT: 'Creó', UPDATE: 'Modificó', DELETE: 'Eliminó' }[r.accion] || r.accion}</td><td>{r.tabla}</td><td>{r.registro_id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Ajustes() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || (isAdmin ? 'empresa' : 'cuenta');
  const tabs = isAdmin
    ? [['empresa', 'Empresa'], ['respaldo', 'Respaldo'], ['bitacora', 'Bitácora'], ['cuenta', 'Mi cuenta']]
    : [['cuenta', 'Mi cuenta']];
  return (
    <>
      <PageHead title={isAdmin ? 'Ajustes' : 'Mi cuenta'} />
      <div className="tabs">
        {tabs.map(([k, t]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setSp({ tab: k })}>{t}</button>)}
      </div>
      {tab === 'empresa' && isAdmin && <Empresa />}
      {tab === 'respaldo' && isAdmin && <Respaldo />}
      {tab === 'bitacora' && isAdmin && <Bitacora />}
      {tab === 'cuenta' && <MiCuenta />}
    </>
  );
}
