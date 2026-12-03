import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { TIPOS_CLIENTE, errMsg, norm } from '../lib/util.js';

const VACIO = { nombre: '', tipo: 'Hospital', rfc: '', estado: 'Activo', contacto: '', telefono: '', correo: '', direccion: '', ciudad: '', estado_ub: '', notas: '' };

export default function Clientes() {
  const { isAdmin } = useAuth();
  const { d, save, remove } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [estado, setEstado] = useState('');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);

  const n = norm(q);
  const lista = d.clientes.filter(
    (c) => (!estado || c.estado === estado) && (!n || norm([c.nombre, c.id, c.contacto, c.ciudad, c.rfc].join(' ')).includes(n))
  );
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const guardar = async () => {
    if (!f.nombre.trim()) return toast('El nombre es obligatorio', 'err');
    setBusy(true);
    try {
      const { id, created_at, updated_at, ...vals } = f;
      await save('clientes', vals, id);
      toast('Cliente guardado');
      setF(null);
    } catch (e) { toast(errMsg(e), 'err'); }
    setBusy(false);
  };

  const borrar = async (c) => {
    if (!window.confirm(`¿Eliminar a ${c.nombre}? Si tiene equipos u órdenes no se podrá; en ese caso márcalo Inactivo.`)) return;
    try { await remove('clientes', c.id); toast('Cliente eliminado'); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <>
      <PageHead title="Clientes">
        {isAdmin && <button className="btn primary" onClick={() => setF({ ...VACIO })}><Plus size={18} /> Nuevo cliente</button>}
      </PageHead>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" placeholder="Buscar cliente…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={estado} onChange={setEstado} placeholder="Todos los estados" options={['Activo', 'Inactivo']} />
      </div>
      <div className="card flush">
        {lista.length === 0 && <Empty>No hay clientes</Empty>}
        {lista.map((c) => {
          const neq = d.equipos.filter((e) => e.cliente_id === c.id).length;
          const nor = d.ordenes.filter((o) => o.cliente_id === c.id).length;
          return (
            <div className="item" key={c.id}>
              <div className="grow" onClick={() => nav('/equipos?cliente=' + c.id)}>
                <div className="t">{c.nombre} <Badge kind={c.estado === 'Activo' ? 'ok' : 'muted'}>{c.estado}</Badge></div>
                <div className="s">{c.id} · {c.tipo} · {c.ciudad || 'Sin ciudad'} · {neq} equipos · {nor} órdenes</div>
                <div className="s">{[c.contacto, c.telefono, c.correo].filter(Boolean).join(' · ')}</div>
              </div>
              {isAdmin && (
                <>
                  <button className="btn icon ghost" onClick={() => setF({ ...c })} aria-label="Editar"><Pencil size={17} /></button>
                  <button className="btn icon ghost danger" onClick={() => borrar(c)} aria-label="Eliminar"><Trash2 size={17} /></button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {f && (
        <Modal title={f.id ? 'Editar cliente ' + f.id : 'Nuevo cliente'} onClose={() => setF(null)}
          footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" onClick={guardar} disabled={busy}>Guardar</button></>}>
          <Field label="Nombre *"><input className="input" value={f.nombre} onChange={set('nombre')} /></Field>
          <div className="grid g2">
            <Field label="Tipo"><Select value={f.tipo} onChange={(v) => setF({ ...f, tipo: v })} options={TIPOS_CLIENTE} /></Field>
            <Field label="Estado"><Select value={f.estado} onChange={(v) => setF({ ...f, estado: v })} options={['Activo', 'Inactivo']} /></Field>
            <Field label="RFC"><input className="input" value={f.rfc} onChange={set('rfc')} /></Field>
            <Field label="Contacto"><input className="input" value={f.contacto} onChange={set('contacto')} /></Field>
            <Field label="Teléfono"><input className="input" type="tel" value={f.telefono} onChange={set('telefono')} /></Field>
            <Field label="Correo"><input className="input" type="email" value={f.correo} onChange={set('correo')} /></Field>
            <Field label="Ciudad"><input className="input" value={f.ciudad} onChange={set('ciudad')} /></Field>
            <Field label="Estado (ubicación)"><input className="input" value={f.estado_ub} onChange={set('estado_ub')} /></Field>
          </div>
          <Field label="Dirección"><input className="input" value={f.direccion} onChange={set('direccion')} /></Field>
          <Field label="Notas"><textarea className="input" value={f.notas} onChange={set('notas')} /></Field>
        </Modal>
      )}
    </>
  );
}
