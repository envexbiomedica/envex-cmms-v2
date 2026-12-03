import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, Plus, Printer, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { supabase } from '../lib/supabase.js';
import { Badge, Empty, Field, PageHead, Select, useToast } from '../components/UI.jsx';
import Firma from '../components/Firma.jsx';
import {
  ESTADOS_EQUIPO, ESTADOS_ORDEN, PRIORIDADES, TIPOS_SERVICIO, comprimirImagen, errMsg, fmtFecha, hhmm, hoyLocal, kindOrden,
  money, vacioNull,
} from '../lib/util.js';

const arr = (v) => (Array.isArray(v) ? v : []);

function init(o) {
  return {
    estado: o.estado, prioridad: o.prioridad, tipo_servicio: o.tipo_servicio, especialista_id: o.especialista_id || '',
    fecha_programada: o.fecha_programada || '', fecha_cierre: o.fecha_cierre || '', estado_equipo: o.estado_equipo || 'Funcionando',
    problema: o.problema || '', causa: o.causa || '', trabajo: o.trabajo || '', observaciones: o.observaciones || '',
    motivo_cancel: o.motivo_cancel || '', refacciones: arr(o.refacciones), pruebas: arr(o.pruebas),
    hora_inicio: hhmm(o.hora_inicio), hora_fin: hhmm(o.hora_fin), condicion_final: o.condicion_final || '',
    firma_esp_nombre: o.firma_esp_nombre || '', firma_esp_fecha: o.firma_esp_fecha || '',
    firma_cli_nombre: o.firma_cli_nombre || '', firma_cli_fecha: o.firma_cli_fecha || '',
  };
}

function Detalle({ id }) {
  const { isAdmin, profile } = useAuth();
  const { d, save, ingeniero, config, costoMap, clienteMap, equipoMap, loadTable } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const o = d.ordenes.find((x) => x.id === id);
  const [f, setF] = useState(() => (o ? init(o) : null));
  const [firmaCli, setFirmaCli] = useState(null);
  const [firmaCambio, setFirmaCambio] = useState(false);
  const [firmaLista, setFirmaLista] = useState(false);
  const [costos, setCostos] = useState({ costo_servicio: '', costo_refacciones: '' });
  const [fotoUrls, setFotoUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const fileRef = useRef(null);

  // La firma (imagen pesada) se pide solo al abrir la orden
  useEffect(() => {
    if (!o) return;
    supabase.from('ordenes').select('firma_cli_img').eq('id', id).maybeSingle().then(({ data }) => {
      setFirmaCli(data?.firma_cli_img || null);
      setFirmaLista(true);
    });
  }, [id]); // eslint-disable-line

  useEffect(() => {
    const c = costoMap[id];
    if (c) setCostos({ costo_servicio: c.costo_servicio ?? '', costo_refacciones: c.costo_refacciones ?? '' });
  }, [id, costoMap]);

  const fotos = arr(o?.fotos);
  useEffect(() => {
    if (!fotos.length) return;
    supabase.storage.from('evidencias').createSignedUrls(fotos, 3600).then(({ data }) => {
      const m = {};
      (data || []).forEach((x) => { if (x.signedUrl) m[x.path] = x.signedUrl; });
      setFotoUrls(m);
    });
  }, [fotos.join('|')]); // eslint-disable-line

  if (!o || !f) return <div className="card"><Empty>Orden no encontrada. <Link to="/ordenes">Volver</Link></Empty></div>;

  const cli = clienteMap[o.cliente_id];
  const eq = equipoMap[o.equipo_id];
  const puede = isAdmin || o.especialista_id === profile.id;
  const bloqueada = !puede || (o.estado === 'Cerrada' && !isAdmin);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const payload = (extra = {}) => {
    const v = {
      estado: f.estado, tipo_servicio: f.tipo_servicio, estado_equipo: f.estado_equipo,
      fecha_programada: vacioNull(f.fecha_programada), fecha_cierre: vacioNull(f.fecha_cierre),
      problema: f.problema, causa: f.causa, trabajo: f.trabajo, observaciones: f.observaciones, motivo_cancel: f.motivo_cancel,
      refacciones: f.refacciones.filter((r) => r.desc?.trim()), pruebas: f.pruebas.filter((p) => p.nombre?.trim()),
      hora_inicio: vacioNull(f.hora_inicio), hora_fin: vacioNull(f.hora_fin), condicion_final: f.condicion_final,
      firma_esp_nombre: f.firma_esp_nombre, firma_esp_fecha: vacioNull(f.firma_esp_fecha),
      firma_cli_nombre: f.firma_cli_nombre, firma_cli_fecha: vacioNull(f.firma_cli_fecha),
      ...extra,
    };
    if (isAdmin) { v.prioridad = f.prioridad; v.especialista_id = vacioNull(f.especialista_id); }
    if (firmaCambio) v.firma_cli_img = firmaCli;
    return v;
  };

  const guardar = async (extra = {}, msg = 'Cambios guardados') => {
    setBusy(true);
    try {
      await save('ordenes', payload(extra), id, 'id');
      if (isAdmin && (costos.costo_servicio !== '' || costos.costo_refacciones !== '')) {
        const { error } = await supabase.from('ordenes_admin').upsert({
          orden_id: id, costo_servicio: vacioNull(costos.costo_servicio), costo_refacciones: vacioNull(costos.costo_refacciones),
        });
        if (error) throw error;
        loadTable('ordenes_admin');
      }
      setFirmaCambio(false);
      toast(msg);
      return true;
    } catch (e) { toast(errMsg(e), 'err'); return false; } finally { setBusy(false); }
  };

  const cerrar = async () => {
    const faltan = [];
    if (!f.trabajo.trim()) faltan.push('trabajo realizado');
    if (!f.condicion_final.trim()) faltan.push('condición final del equipo');
    if (faltan.length) return toast('Para cerrar falta: ' + faltan.join(', '), 'err');
    if (!window.confirm('¿Cerrar la orden? Se actualizará el estado del equipo y su próximo mantenimiento.')) return;
    const fecha = f.fecha_cierre || hoyLocal();
    setF({ ...f, estado: 'Cerrada', fecha_cierre: fecha });
    const ok = await guardar({ estado: 'Cerrada', fecha_cierre: fecha }, 'Orden cerrada');
    if (!ok) setF((x) => ({ ...x, estado: o.estado, fecha_cierre: o.fecha_cierre || '' }));
    else loadTable('equipos');
  };

  const subirFotos = async (files) => {
    if (!files?.length) return;
    setSubiendo(true);
    try {
      const nuevas = [];
      for (const file of Array.from(files)) {
        const blob = await comprimirImagen(file);
        const path = `${o.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
        const { error } = await supabase.storage.from('evidencias').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        nuevas.push(path);
      }
      await save('ordenes', { fotos: [...fotos, ...nuevas] }, id, 'id');
      toast(`${nuevas.length} foto(s) agregada(s)`);
    } catch (e) { toast(errMsg(e), 'err'); }
    setSubiendo(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const quitarFoto = async (p) => {
    if (!window.confirm('¿Quitar esta foto?')) return;
    try {
      await save('ordenes', { fotos: fotos.filter((x) => x !== p) }, id, 'id');
      if (isAdmin) await supabase.storage.from('evidencias').remove([p]);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const borrarOrden = async () => {
    if (!window.confirm('¿Eliminar definitivamente esta orden?')) return;
    const { error } = await supabase.from('ordenes').delete().eq('id', id);
    if (error) return toast(errMsg(error), 'err');
    loadTable('ordenes');
    toast('Orden eliminada');
    nav('/ordenes');
  };

  const lista = (k, vacio) => ({
    add: () => setF({ ...f, [k]: [...f[k], vacio] }),
    del: (i) => setF({ ...f, [k]: f[k].filter((_, j) => j !== i) }),
    upd: (i, campo, val) => setF({ ...f, [k]: f[k].map((x, j) => (j === i ? { ...x, [campo]: val } : x)) }),
  });
  const ref = lista('refacciones', { desc: '', cant: 1 });
  const pru = lista('pruebas', { nombre: '', resultado: 'Aprobado' });

  return (
    <>
      <div className="screen-only">
        <div className="pagehead">
          <button className="btn ghost icon" onClick={() => nav(-1)} aria-label="Volver"><ArrowLeft size={20} /></button>
          <h1>{o.id}</h1>
          <Badge kind={kindOrden(o.estado)}>{o.estado}</Badge>
          <button className="btn" onClick={() => window.print()}><Printer size={18} /> Reporte / PDF</button>
          {isAdmin && <button className="btn icon danger" onClick={borrarOrden} aria-label="Eliminar"><Trash2 size={18} /></button>}
        </div>
        {bloqueada && (
          <div className="banner info">
            {!puede ? 'Esta orden está asignada a otro ingeniero: solo puedes consultarla.' : 'La orden está cerrada. Solo el administrador puede modificarla.'}
          </div>
        )}

        <div className="card mb">
          <div className="grid g2">
            <div><div className="small muted">Cliente</div><b>{cli?.nombre}</b></div>
            <div>
              <div className="small muted">Equipo</div>
              {eq ? <Link to={'/equipos/' + eq.id}><b>{eq.marca} {eq.modelo}</b></Link> : '—'}
              <div className="small muted">{eq && `${eq.id} · S/N ${eq.serie} · ${eq.servicio || ''}`}</div>
            </div>
          </div>
        </div>

        <fieldset disabled={bloqueada || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className="card mb">
            <h2>Datos del servicio</h2>
            <div className="grid g3">
              <Field label="Estado"><Select value={f.estado} onChange={(v) => setF({ ...f, estado: v })} options={ESTADOS_ORDEN} /></Field>
              <Field label="Tipo de servicio"><Select value={f.tipo_servicio} onChange={(v) => setF({ ...f, tipo_servicio: v })} options={TIPOS_SERVICIO} /></Field>
              {isAdmin && <Field label="Prioridad"><Select value={f.prioridad} onChange={(v) => setF({ ...f, prioridad: v })} options={PRIORIDADES} /></Field>}
              {isAdmin && (
                <Field label="Ingeniero asignado">
                  <Select value={f.especialista_id} onChange={(v) => setF({ ...f, especialista_id: v })} placeholder="Sin asignar"
                    options={d.profiles.filter((p) => p.activo).map((p) => ({ value: p.id, label: p.nombre }))} />
                </Field>
              )}
              <Field label="Fecha programada"><input className="input" type="date" value={f.fecha_programada} onChange={set('fecha_programada')} /></Field>
              <Field label="Fecha de cierre"><input className="input" type="date" value={f.fecha_cierre} onChange={set('fecha_cierre')} /></Field>
              <Field label="Hora de inicio"><input className="input" type="time" value={f.hora_inicio} onChange={set('hora_inicio')} /></Field>
              <Field label="Hora de fin"><input className="input" type="time" value={f.hora_fin} onChange={set('hora_fin')} /></Field>
              <Field label="Estado del equipo al terminar"><Select value={f.estado_equipo} onChange={(v) => setF({ ...f, estado_equipo: v })} options={ESTADOS_EQUIPO} /></Field>
            </div>
            <Field label="Problema reportado"><textarea className="input" value={f.problema} onChange={set('problema')} /></Field>
            <Field label="Causa / diagnóstico"><textarea className="input" value={f.causa} onChange={set('causa')} /></Field>
            <Field label="Trabajo realizado" hint="Obligatorio para cerrar la orden."><textarea className="input" value={f.trabajo} onChange={set('trabajo')} /></Field>
            <Field label="Condición final del equipo" hint="Obligatorio para cerrar. Ej: Operativo, en observación…"><input className="input" value={f.condicion_final} onChange={set('condicion_final')} /></Field>
            <Field label="Observaciones / recomendaciones"><textarea className="input" value={f.observaciones} onChange={set('observaciones')} /></Field>
            {f.estado === 'Cancelada' && <Field label="Motivo de cancelación *"><input className="input" value={f.motivo_cancel} onChange={set('motivo_cancel')} /></Field>}
          </div>

          <div className="grid g2 mb">
            <div className="card">
              <div className="row"><h2 className="grow" style={{ margin: 0 }}>Refacciones usadas</h2><button type="button" className="btn sm" onClick={ref.add}><Plus size={15} /> Agregar</button></div>
              {f.refacciones.length === 0 && <p className="muted small">Ninguna</p>}
              {f.refacciones.map((r, i) => (
                <div className="row mt" key={i}>
                  <input className="input grow" placeholder="Descripción" value={r.desc} onChange={(e) => ref.upd(i, 'desc', e.target.value)} />
                  <input className="input" style={{ width: 70 }} type="number" min="1" value={r.cant} onChange={(e) => ref.upd(i, 'cant', e.target.value)} />
                  <button type="button" className="btn icon ghost danger" onClick={() => ref.del(i)}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
            <div className="card">
              <div className="row"><h2 className="grow" style={{ margin: 0 }}>Pruebas / verificaciones</h2><button type="button" className="btn sm" onClick={pru.add}><Plus size={15} /> Agregar</button></div>
              {f.pruebas.length === 0 && <p className="muted small">Ninguna</p>}
              {f.pruebas.map((p, i) => (
                <div className="row mt" key={i}>
                  <input className="input grow" placeholder="Prueba (ej. Seguridad eléctrica)" value={p.nombre} onChange={(e) => pru.upd(i, 'nombre', e.target.value)} />
                  <select className="input" style={{ width: 120 }} value={p.resultado} onChange={(e) => pru.upd(i, 'resultado', e.target.value)}>
                    {['Aprobado', 'Rechazado', 'N/A'].map((x) => <option key={x}>{x}</option>)}
                  </select>
                  <button type="button" className="btn icon ghost danger" onClick={() => pru.del(i)}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="card mb">
            <div className="row"><h2 className="grow" style={{ margin: 0 }}>Fotos de evidencia ({fotos.length})</h2>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => subirFotos(e.target.files)} />
              <button type="button" className="btn sm" onClick={() => fileRef.current?.click()} disabled={subiendo}><Camera size={16} /> {subiendo ? 'Subiendo…' : 'Tomar / elegir foto'}</button>
            </div>
            <div className="grid g4 mt">
              {fotos.map((p) => (
                <div key={p} style={{ position: 'relative' }}>
                  {fotoUrls[p] ? <img src={fotoUrls[p]} alt="evidencia" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8 }} /> : <div className="empty small">Cargando…</div>}
                  <button type="button" className="btn sm danger" style={{ position: 'absolute', top: 4, right: 4 }} onClick={() => quitarFoto(p)}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="card mb">
            <h2>Firmas</h2>
            <div className="grid g2">
              <div>
                <Field label="Ingeniero que realizó el servicio"><input className="input" value={f.firma_esp_nombre} onChange={set('firma_esp_nombre')} placeholder={ingeniero(o.especialista_id)} /></Field>
                <Field label="Fecha"><input className="input" type="date" value={f.firma_esp_fecha} onChange={set('firma_esp_fecha')} /></Field>
              </div>
              <div>
                <Field label="Quien recibe (cliente)"><input className="input" value={f.firma_cli_nombre} onChange={set('firma_cli_nombre')} /></Field>
                <Field label="Fecha"><input className="input" type="date" value={f.firma_cli_fecha} onChange={set('firma_cli_fecha')} /></Field>
              </div>
            </div>
            <label className="small muted">Firma del cliente</label>
            {firmaLista && <Firma value={firmaCli} disabled={bloqueada || busy} onChange={(v) => { setFirmaCli(v); setFirmaCambio(true); }} />}
          </div>

          {isAdmin && (
            <div className="card mb">
              <h2>Costos <span className="small muted">(solo el administrador los ve)</span></h2>
              <div className="grid g2">
                <Field label="Costo del servicio"><input className="input" type="number" min="0" step="0.01" value={costos.costo_servicio} onChange={(e) => setCostos({ ...costos, costo_servicio: e.target.value })} /></Field>
                <Field label="Costo de refacciones"><input className="input" type="number" min="0" step="0.01" value={costos.costo_refacciones} onChange={(e) => setCostos({ ...costos, costo_refacciones: e.target.value })} /></Field>
              </div>
            </div>
          )}

          {!bloqueada && (
            <div className="row wrap" style={{ position: 'sticky', bottom: 70, background: 'var(--bg)', padding: '10px 0' }}>
              <button type="button" className="btn primary" onClick={() => guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
              {o.estado !== 'Cerrada' && <button type="button" className="btn" onClick={cerrar} disabled={busy}><CheckCircle2 size={18} /> Cerrar orden</button>}
            </div>
          )}
        </fieldset>
      </div>

      <Reporte o={o} f={f} cli={cli} eq={eq} config={config} fotoUrls={fotoUrls} firmaCli={firmaCli} ingeniero={ingeniero(o.especialista_id)} costo={isAdmin ? costoMap[id] : null} />
    </>
  );
}

function Reporte({ o, f, cli, eq, config, fotoUrls, firmaCli, ingeniero }) {
  return (
    <div className="print-only rpt">
      <div className="hd">
        <div>
          <h1>REPORTE DE SERVICIO</h1>
          <div>{o.id} · {o.tipo_servicio}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <img src="/logo.png" alt="" style={{ height: 52 }} />
          <div><b>{config?.nombre_comercial || 'ENVEX BIOMÉDICA'}</b></div>
          <div style={{ fontSize: '9pt' }}>{[config?.rfc && 'RFC ' + config.rfc, config?.telefono, config?.correo].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <table>
        <tbody>
          <tr><th>Cliente</th><td>{cli?.nombre}</td><th>Fecha de servicio</th><td>{fmtFecha(f.fecha_cierre || f.fecha_programada)}</td></tr>
          <tr><th>Equipo</th><td>{eq?.marca} {eq?.modelo}</td><th>ID / Serie</th><td>{eq?.id} / {eq?.serie}</td></tr>
          <tr><th>Área</th><td>{eq?.servicio} {eq?.habitacion}</td><th>Inventario cliente</th><td>{eq?.inv_cliente}</td></tr>
          <tr><th>Ingeniero</th><td>{ingeniero}</td><th>Horario</th><td>{f.hora_inicio} – {f.hora_fin}</td></tr>
        </tbody>
      </table>
      <h3>Problema reportado</h3><div>{f.problema || '—'}</div>
      <h3>Diagnóstico</h3><div>{f.causa || '—'}</div>
      <h3>Trabajo realizado</h3><div style={{ whiteSpace: 'pre-wrap' }}>{f.trabajo || '—'}</div>
      {f.refacciones.length > 0 && (
        <>
          <h3>Refacciones</h3>
          <table><thead><tr><th>Descripción</th><th style={{ width: 60 }}>Cant.</th></tr></thead>
            <tbody>{f.refacciones.map((r, i) => <tr key={i}><td>{r.desc}</td><td>{r.cant}</td></tr>)}</tbody></table>
        </>
      )}
      {f.pruebas.length > 0 && (
        <>
          <h3>Pruebas y verificaciones</h3>
          <table><thead><tr><th>Prueba</th><th style={{ width: 100 }}>Resultado</th></tr></thead>
            <tbody>{f.pruebas.map((p, i) => <tr key={i}><td>{p.nombre}</td><td>{p.resultado}</td></tr>)}</tbody></table>
        </>
      )}
      <h3>Condición final</h3><div>{f.condicion_final || '—'} (estado del equipo: {f.estado_equipo})</div>
      {f.observaciones && (<><h3>Observaciones</h3><div>{f.observaciones}</div></>)}
      {arr(o.fotos).length > 0 && (
        <>
          <h3>Evidencia fotográfica</h3>
          <div className="photos">{arr(o.fotos).map((p) => fotoUrls[p] && <img key={p} src={fotoUrls[p]} alt="" />)}</div>
        </>
      )}
      <div className="sigs">
        <div>{f.firma_esp_nombre || ingeniero}<br />Ingeniero de servicio · {fmtFecha(f.firma_esp_fecha)}</div>
        <div>{firmaCli && <img src={firmaCli} alt="" />}{f.firma_cli_nombre}<br />Recibe (cliente) · {fmtFecha(f.firma_cli_fecha)}</div>
      </div>
    </div>
  );
}

export default function OrdenDetalle() {
  const { id } = useParams();
  return <Detalle key={id} id={id} />;
}
