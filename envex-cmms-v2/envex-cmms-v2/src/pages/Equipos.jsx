import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { ESTADOS_EQUIPO, RIESGOS, diasHasta, errMsg, hoyLocal, kindEquipo, norm, vacioNull } from '../lib/util.js';

export const EQ_VACIO = {
  inventario: 'cliente', cliente_id: '', marca: '', modelo: '', tipo: '', serie: 'S/N', inv_cliente: 'S/N', servicio: '', habitacion: '',
  estado: 'Funcionando', alimentacion: '110V', depto_resp: 'Ingeniería Biomédica', riesgo: 'Medio', ano: '', descripcion: '',
  frec_mp: 180, prox_mp: '', fecha_calib: '', prox_calib: '', vida_util: '',
};

export function EquipoForm({ inicial, onClose, onSaved }) {
  const { d, save } = useData();
  const toast = useToast();
  const [f, setF] = useState(inicial);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const guardar = async () => {
    if (!f.marca.trim() || !f.modelo.trim()) return toast('Marca y modelo son obligatorios', 'err');
    if (f.inventario === 'cliente' && !f.cliente_id) return toast('Elige el cliente', 'err');
    setBusy(true);
    try {
      const { id, created_at, updated_at, extra, resultado_calib, ...rest } = f;
      const vals = {
        ...rest,
        cliente_id: f.inventario === 'envex' ? vacioNull(f.cliente_id) : f.cliente_id,
        frec_mp: f.frec_mp === '' || f.frec_mp === null ? null : parseInt(f.frec_mp, 10),
        prox_mp: vacioNull(f.prox_mp),
        fecha_calib: vacioNull(f.fecha_calib),
        prox_calib: vacioNull(f.prox_calib),
      };
      const r = await save('equipos', vals, id);
      toast('Equipo guardado');
      onSaved?.(r);
      onClose();
    } catch (e) { toast(errMsg(e), 'err'); }
    setBusy(false);
  };

  return (
    <Modal wide title={f.id ? 'Editar equipo ' + f.id : 'Nuevo equipo'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={guardar} disabled={busy}>Guardar</button></>}>
      <div className="grid g2">
        <Field label="Inventario"><Select value={f.inventario} onChange={(v) => setF({ ...f, inventario: v })} options={[{ value: 'cliente', label: 'Equipo de un cliente' }, { value: 'envex', label: 'Inventario propio de ENVEX' }]} /></Field>
        <Field label={f.inventario === 'cliente' ? 'Cliente *' : 'Cliente (opcional)'}>
          <Select value={f.cliente_id} onChange={(v) => setF({ ...f, cliente_id: v })} placeholder="— Elegir —"
            options={d.clientes.filter((c) => c.estado === 'Activo' || c.id === f.cliente_id).map((c) => ({ value: c.id, label: c.nombre }))} />
        </Field>
        <Field label="Marca *"><input className="input" value={f.marca} onChange={set('marca')} /></Field>
        <Field label="Modelo *"><input className="input" value={f.modelo} onChange={set('modelo')} /></Field>
        <Field label="Tipo de equipo"><input className="input" value={f.tipo} onChange={set('tipo')} placeholder="Monitor de signos vitales…" /></Field>
        <Field label="Estado"><Select value={f.estado} onChange={(v) => setF({ ...f, estado: v })} options={ESTADOS_EQUIPO} /></Field>
        <Field label="N° de serie"><input className="input" value={f.serie} onChange={set('serie')} /></Field>
        <Field label="N° de inventario del cliente" hint="No se puede repetir dentro del mismo cliente (S/N sí)."><input className="input" value={f.inv_cliente} onChange={set('inv_cliente')} /></Field>
        <Field label="Servicio / área"><input className="input" value={f.servicio} onChange={set('servicio')} /></Field>
        <Field label="Habitación / ubicación"><input className="input" value={f.habitacion} onChange={set('habitacion')} /></Field>
        <Field label="Alimentación"><input className="input" value={f.alimentacion} onChange={set('alimentacion')} /></Field>
        <Field label="Riesgo"><Select value={f.riesgo} onChange={(v) => setF({ ...f, riesgo: v })} options={RIESGOS} /></Field>
        <Field label="Año"><input className="input" value={f.ano} onChange={set('ano')} /></Field>
        <Field label="Vida útil"><input className="input" value={f.vida_util} onChange={set('vida_util')} /></Field>
        <Field label="Frecuencia de MP (días)" hint="Al cerrar un preventivo, el próximo MP se calcula solo."><input className="input" type="number" min="0" value={f.frec_mp ?? ''} onChange={set('frec_mp')} /></Field>
        <Field label="Próximo MP"><input className="input" type="date" value={f.prox_mp || ''} onChange={set('prox_mp')} /></Field>
        <Field label="Última calibración"><input className="input" type="date" value={f.fecha_calib || ''} onChange={set('fecha_calib')} /></Field>
        <Field label="Próxima calibración"><input className="input" type="date" value={f.prox_calib || ''} onChange={set('prox_calib')} /></Field>
      </div>
      <Field label="Descripción / notas"><textarea className="input" value={f.descripcion} onChange={set('descripcion')} /></Field>
    </Modal>
  );
}

export default function Equipos() {
  const { isAdmin } = useAuth();
  const { d, cliente } = useData();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [q, setQ] = useState('');
  const [cli, setCli] = useState(sp.get('cliente') || '');
  const [estado, setEstado] = useState('');
  const [filtro, setFiltro] = useState(sp.get('filtro') || '');
  const [nuevo, setNuevo] = useState(false);
  const hoy = hoyLocal();

  const n = norm(q);
  const lista = d.equipos.filter((e) => {
    if (cli && e.cliente_id !== cli) return false;
    if (estado && e.estado !== estado) return false;
    if (!estado && e.estado === 'Dado de Baja' && !filtro) return false;
    if (filtro === 'mp' && !(e.prox_mp && e.prox_mp < hoy && e.estado !== 'Dado de Baja')) return false;
    if (filtro === 'mp30' && !(e.prox_mp && e.prox_mp >= hoy && diasHasta(e.prox_mp) <= 30)) return false;
    if (filtro === 'calib' && !(e.prox_calib && e.prox_calib < hoy && e.estado !== 'Dado de Baja')) return false;
    if (filtro === 'fuera' && !(e.estado === 'Fuera de Servicio' || e.estado === 'En reparación')) return false;
    return !n || norm([e.id, e.marca, e.modelo, e.tipo, e.serie, e.inv_cliente, e.servicio, e.habitacion].join(' ')).includes(n);
  });

  return (
    <>
      <PageHead title="Equipos">
        {isAdmin && <button className="btn primary" onClick={() => setNuevo(true)}><Plus size={18} /> Nuevo equipo</button>}
      </PageHead>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" placeholder="Marca, modelo, serie, inventario…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={cli} onChange={setCli} placeholder="Todos los clientes" options={d.clientes.map((c) => ({ value: c.id, label: c.nombre }))} />
        <Select value={estado} onChange={setEstado} placeholder="Estado (sin dados de baja)" options={ESTADOS_EQUIPO} />
        <Select value={filtro} onChange={setFiltro} placeholder="Sin filtro de mantenimiento"
          options={[{ value: 'mp', label: 'MP vencido' }, { value: 'mp30', label: 'MP en 30 días' }, { value: 'calib', label: 'Calibración vencida' }, { value: 'fuera', label: 'Fuera de servicio / reparación' }]} />
      </div>
      <p className="muted small">{lista.length} equipo(s)</p>
      <div className="card flush">
        {lista.length === 0 && <Empty>No hay equipos con esos filtros</Empty>}
        {lista.slice(0, 300).map((e) => {
          const dd = diasHasta(e.prox_mp);
          return (
            <div className="item" key={e.id} onClick={() => nav('/equipos/' + e.id)}>
              <div className="grow">
                <div className="t">{e.marca} {e.modelo} <Badge kind={kindEquipo(e.estado)}>{e.estado}</Badge></div>
                <div className="s">{e.id} · {e.tipo || 'Sin tipo'} · S/N {e.serie} · {cliente(e.cliente_id)}{e.servicio ? ' · ' + e.servicio : ''}</div>
              </div>
              {dd !== null && <Badge kind={dd < 0 ? 'bad' : dd <= 30 ? 'warn' : 'muted'}>{dd < 0 ? 'MP vencido' : 'MP en ' + dd + ' d'}</Badge>}
            </div>
          );
        })}
        {lista.length > 300 && <div className="empty small">Mostrando 300 de {lista.length}. Usa los filtros para acotar.</div>}
      </div>
      {nuevo && <EquipoForm inicial={{ ...EQ_VACIO, cliente_id: cli }} onClose={() => setNuevo(false)} onSaved={(r) => nav('/equipos/' + r.id)} />}
    </>
  );
}
