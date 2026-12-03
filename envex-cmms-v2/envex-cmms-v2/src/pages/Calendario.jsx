import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { ABIERTAS, errMsg, fmtFecha, hhmm, hoyLocal } from '../lib/util.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const iso = (y, m, dd) => `${y}-${String(m + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;

export default function Calendario() {
  const { isAdmin, profile } = useAuth();
  const { d, save, remove, cliente, equipoTxt } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const hoy = hoyLocal();
  const [y0, m0] = hoy.split('-').map(Number);
  const [y, setY] = useState(y0);
  const [m, setM] = useState(m0 - 1);
  const [sel, setSel] = useState(hoy);
  const [f, setF] = useState(null);

  // Todo lo que pasa cada día: eventos, órdenes programadas y MP por vencer
  const porDia = useMemo(() => {
    const mapa = {};
    const add = (fecha, it) => { if (fecha) (mapa[fecha] ||= []).push(it); };
    d.eventos.forEach((e) => add(e.fecha, { k: 'ev', t: `${hhmm(e.hora)} ${e.titulo}`, s: `${e.tipo}${e.cliente_id ? ' · ' + cliente(e.cliente_id) : ''}`, id: e.id, ev: e }));
    d.ordenes.filter((o) => ABIERTAS.includes(o.estado) && (isAdmin || o.especialista_id === profile.id))
      .forEach((o) => add(o.fecha_programada, { k: 'os', t: `${o.id} · ${equipoTxt(o.equipo_id)}`, s: `${o.tipo_servicio} · ${cliente(o.cliente_id)}`, to: '/ordenes/' + o.id }));
    d.equipos.filter((e) => e.estado !== 'Dado de Baja')
      .forEach((e) => add(e.prox_mp, { k: 'mp', t: `MP: ${e.marca} ${e.modelo}`, s: `${e.id} · ${cliente(e.cliente_id)}`, to: '/equipos/' + e.id }));
    return mapa;
  }, [d, isAdmin, profile.id, cliente, equipoTxt]);

  const primero = new Date(y, m, 1);
  const offset = (primero.getDay() + 6) % 7;
  const nDias = new Date(y, m + 1, 0).getDate();
  const celdas = [];
  for (let i = 0; i < offset; i++) celdas.push(null);
  for (let i = 1; i <= nDias; i++) celdas.push(i);
  while (celdas.length % 7) celdas.push(null);

  const mover = (n) => {
    const dt = new Date(y, m + n, 1);
    setY(dt.getFullYear());
    setM(dt.getMonth());
  };

  const guardar = async () => {
    if (!f.titulo.trim() || !f.fecha) return toast('Título y fecha son obligatorios', 'err');
    try {
      await save('eventos', { titulo: f.titulo, fecha: f.fecha, hora: f.hora || '09:00', tipo: f.tipo, para: f.para || null, notas: f.notas }, null);
      toast('Evento creado');
      setF(null);
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const borrar = async (id) => {
    if (!window.confirm('¿Eliminar el evento?')) return;
    try { await remove('eventos', id); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const delDia = (porDia[sel] || []).slice().sort((a, b) => a.k.localeCompare(b.k));

  return (
    <>
      <PageHead title="Calendario">
        {isAdmin && <button className="btn primary" onClick={() => setF({ titulo: '', fecha: sel, hora: '09:00', tipo: 'Visita', para: '', notas: '' })}><Plus size={18} /> Nuevo evento</button>}
      </PageHead>
      <div className="card mb">
        <div className="row mb">
          <button className="btn icon" onClick={() => mover(-1)}><ChevronLeft size={18} /></button>
          <h2 className="grow right" style={{ textAlign: 'center', margin: 0 }}>{MESES[m]} {y}</h2>
          <button className="btn icon" onClick={() => mover(1)}><ChevronRight size={18} /></button>
        </div>
        <div className="cal">
          {DOW.map((x) => <div key={x} className="dow">{x}</div>)}
          {celdas.map((dd, i) => {
            if (!dd) return <div key={i} className="day out" />;
            const k = iso(y, m, dd);
            const its = porDia[k] || [];
            return (
              <div key={i} className={'day' + (k === hoy ? ' today' : '') + (k === sel ? ' sel' : '')} onClick={() => setSel(k)}>
                <b>{dd}</b>
                {its.slice(0, 3).map((it, j) => <span key={j} className={'pill ' + it.k}>{it.t}</span>)}
                {its.length > 3 && <span className="small muted">+{its.length - 3}</span>}
              </div>
            );
          })}
        </div>
        <div className="row small mt wrap">
          <span className="pill ev">Evento</span><span className="pill os">Orden programada</span><span className="pill mp">Mantenimiento preventivo por vencer</span>
        </div>
      </div>

      <div className="card flush">
        <h2 style={{ padding: '14px 16px 0' }}>{fmtFecha(sel)}</h2>
        {delDia.length === 0 && <Empty>Sin actividades este día</Empty>}
        {delDia.map((it, i) => (
          <div className="item" key={i} onClick={() => it.to && nav(it.to)}>
            <span className={'pill ' + it.k} style={{ fontSize: 12 }}>{it.k === 'ev' ? 'Evento' : it.k === 'os' ? 'Orden' : 'MP'}</span>
            <div className="grow"><div className="t">{it.t}</div><div className="s">{it.s}</div></div>
            {it.ev && isAdmin && <button className="btn icon ghost danger" onClick={(e) => { e.stopPropagation(); borrar(it.id); }}><Trash2 size={16} /></button>}
          </div>
        ))}
      </div>

      {f && (
        <Modal title="Nuevo evento" onClose={() => setF(null)}
          footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" onClick={guardar}>Guardar</button></>}>
          <Field label="Título *"><input className="input" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Field>
          <div className="grid g2">
            <Field label="Fecha"><input className="input" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Field>
            <Field label="Hora"><input className="input" type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></Field>
            <Field label="Tipo"><Select value={f.tipo} onChange={(v) => setF({ ...f, tipo: v })} options={['Visita', 'Junta', 'Capacitación', 'Entrega', 'Recordatorio', 'Otro']} /></Field>
            <Field label="Para"><Select value={f.para} onChange={(v) => setF({ ...f, para: v })} placeholder="Todos" options={d.profiles.filter((p) => p.activo).map((p) => ({ value: p.id, label: p.nombre }))} /></Field>
          </div>
          <Field label="Notas"><textarea className="input" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
