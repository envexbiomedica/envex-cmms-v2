import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import {
  ABIERTAS, ESTADOS_ORDEN, PRIORIDADES, TIPOS_SERVICIO, errMsg, fmtFecha, hoyLocal, kindOrden, kindPrioridad, norm,
} from '../lib/util.js';

export function NuevaOrden({ inicial, onClose }) {
  const { isAdmin, profile } = useAuth();
  const { d, save } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState({
    cliente_id: '', equipo_id: '', tipo_servicio: 'Mantenimiento Preventivo', prioridad: 'Media',
    especialista_id: profile.id, fecha_programada: hoyLocal(), problema: '', ...inicial,
  });
  const [busy, setBusy] = useState(false);

  const equipos = d.equipos.filter((e) => e.cliente_id === f.cliente_id && e.estado !== 'Dado de Baja');
  const ingenieros = d.profiles.filter((p) => p.activo);

  const guardar = async () => {
    if (!f.cliente_id || !f.equipo_id) return toast('Elige cliente y equipo', 'err');
    setBusy(true);
    try {
      const r = await save('ordenes', {
        cliente_id: f.cliente_id, equipo_id: f.equipo_id, tipo_servicio: f.tipo_servicio, prioridad: f.prioridad,
        especialista_id: f.especialista_id || null, fecha_programada: f.fecha_programada || null, problema: f.problema,
      }, null, 'id');
      toast('Orden creada: ' + r.id);
      onClose();
      nav('/ordenes/' + r.id);
    } catch (e) { toast(errMsg(e), 'err'); }
    setBusy(false);
  };

  return (
    <Modal title="Nueva orden de servicio" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={guardar} disabled={busy}>Crear orden</button></>}>
      <Field label="Cliente *">
        <Select value={f.cliente_id} onChange={(v) => setF({ ...f, cliente_id: v, equipo_id: '' })} placeholder="— Elegir —"
          options={d.clientes.filter((c) => c.estado === 'Activo').map((c) => ({ value: c.id, label: c.nombre }))} />
      </Field>
      <Field label="Equipo *">
        <Select value={f.equipo_id} onChange={(v) => setF({ ...f, equipo_id: v })} placeholder={f.cliente_id ? '— Elegir —' : 'Primero elige el cliente'}
          options={equipos.map((e) => ({ value: e.id, label: `${e.marca} ${e.modelo} · S/N ${e.serie}${e.servicio ? ' · ' + e.servicio : ''}` }))} />
      </Field>
      <div className="grid g2">
        <Field label="Tipo de servicio"><Select value={f.tipo_servicio} onChange={(v) => setF({ ...f, tipo_servicio: v })} options={TIPOS_SERVICIO} /></Field>
        <Field label="Fecha programada"><input className="input" type="date" value={f.fecha_programada} onChange={(e) => setF({ ...f, fecha_programada: e.target.value })} /></Field>
        {isAdmin && (
          <>
            <Field label="Prioridad"><Select value={f.prioridad} onChange={(v) => setF({ ...f, prioridad: v })} options={PRIORIDADES} /></Field>
            <Field label="Asignar a"><Select value={f.especialista_id} onChange={(v) => setF({ ...f, especialista_id: v })} placeholder="Sin asignar" options={ingenieros.map((p) => ({ value: p.id, label: p.nombre }))} /></Field>
          </>
        )}
      </div>
      <Field label="Problema reportado / motivo"><textarea className="input" value={f.problema} onChange={(e) => setF({ ...f, problema: e.target.value })} /></Field>
    </Modal>
  );
}

export default function Ordenes() {
  const { isAdmin, profile } = useAuth();
  const { d, cliente, equipoTxt, ingeniero } = useData();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState(sp.get('estado') || (isAdmin ? '' : 'abiertas'));
  const [prio, setPrio] = useState(sp.get('prioridad') || '');
  const [ing, setIng] = useState('');
  const [cli, setCli] = useState('');
  const [nueva, setNueva] = useState(sp.get('nueva') === '1');
  const [soloMias, setSoloMias] = useState(false);
  const inicial = sp.get('equipo') ? { cliente_id: d.equipos.find((e) => e.id === sp.get('equipo'))?.cliente_id || '', equipo_id: sp.get('equipo') } : {};

  useEffect(() => {
    if (sp.get('nueva')) setSp({}, { replace: true });
  }, []); // eslint-disable-line

  const hoy = hoyLocal();
  const n = norm(q);
  const lista = d.ordenes.filter((o) => {
    if (estado === 'abiertas' ? !ABIERTAS.includes(o.estado) : estado && o.estado !== estado) return false;
    if (prio && o.prioridad !== prio) return false;
    if (ing && o.especialista_id !== ing) return false;
    if (cli && o.cliente_id !== cli) return false;
    if (soloMias && o.especialista_id !== profile.id) return false;
    return !n || norm([o.id, o.problema, o.tipo_servicio, cliente(o.cliente_id), equipoTxt(o.equipo_id)].join(' ')).includes(n);
  });

  return (
    <>
      <PageHead title="Órdenes de servicio">
        <button className="btn primary" onClick={() => setNueva(true)}><Plus size={18} /> Nueva orden</button>
      </PageHead>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" placeholder="Folio, equipo, cliente, problema…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={estado} onChange={setEstado} placeholder="Todos los estados" options={[{ value: 'abiertas', label: 'Abiertas (todas)' }, ...ESTADOS_ORDEN]} />
        <Select value={prio} onChange={setPrio} placeholder="Toda prioridad" options={PRIORIDADES} />
        <Select value={cli} onChange={setCli} placeholder="Todos los clientes" options={d.clientes.map((c) => ({ value: c.id, label: c.nombre }))} />
        {isAdmin && <Select value={ing} onChange={setIng} placeholder="Todos los ingenieros" options={d.profiles.map((p) => ({ value: p.id, label: p.nombre }))} />}
        {!isAdmin && (
          <label className="row small" style={{ flex: '0 0 auto' }}>
            <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo las mías
          </label>
        )}
      </div>
      <p className="muted small">{lista.length} orden(es)</p>
      <div className="card flush">
        {lista.length === 0 && <Empty>No hay órdenes con esos filtros</Empty>}
        {lista.slice(0, 300).map((o) => {
          const atrasada = ABIERTAS.includes(o.estado) && o.fecha_programada && o.fecha_programada < hoy;
          return (
            <div className="item" key={o.id} onClick={() => nav('/ordenes/' + o.id)}>
              <div className="grow">
                <div className="t">{o.id} · {equipoTxt(o.equipo_id)}</div>
                <div className="s">{cliente(o.cliente_id)} · {o.tipo_servicio} · {ingeniero(o.especialista_id)}</div>
                <div className="s">{o.problema?.slice(0, 90)}</div>
              </div>
              <div className="right">
                <Badge kind={kindOrden(o.estado)}>{o.estado}</Badge>{' '}
                <Badge kind={kindPrioridad(o.prioridad)}>{o.prioridad}</Badge>
                <div className="small" style={{ color: atrasada ? 'var(--bad)' : 'var(--muted)' }}>
                  {o.estado === 'Cerrada' ? 'Cierre ' + fmtFecha(o.fecha_cierre) : o.fecha_programada ? (atrasada ? 'Atrasada · ' : '') + fmtFecha(o.fecha_programada) : ''}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {nueva && <NuevaOrden inicial={inicial} onClose={() => setNueva(false)} />}
    </>
  );
}
