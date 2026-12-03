import { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { errMsg, norm } from '../lib/util.js';

const VACIO = { nombre: '', giro: '', contacto: '', telefono: '', correo: '', rfc: '', ciudad: '', direccion: '', notas: '', estado: 'Activo' };

export default function Proveedores() {
  const { isAdmin } = useAuth();
  const { d, save, remove } = useData();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [f, setF] = useState(null);
  const n = norm(q);
  const lista = d.proveedores.filter((p) => !n || norm([p.nombre, p.giro, p.contacto, p.ciudad].join(' ')).includes(n));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const guardar = async () => {
    if (!f.nombre.trim()) return toast('El nombre es obligatorio', 'err');
    try {
      const { id, created_at, updated_at, ...vals } = f;
      await save('proveedores', vals, id);
      toast('Proveedor guardado');
      setF(null);
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const borrar = async (p) => {
    if (!window.confirm('¿Eliminar a ' + p.nombre + '?')) return;
    try { await remove('proveedores', p.id); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <>
      <PageHead title="Proveedores">
        {isAdmin && <button className="btn primary" onClick={() => setF({ ...VACIO })}><Plus size={18} /> Nuevo proveedor</button>}
      </PageHead>
      <div className="filters"><div className="search"><Search size={18} /><input className="input" placeholder="Buscar proveedor…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <div className="card flush">
        {lista.length === 0 && <Empty>No hay proveedores</Empty>}
        {lista.map((p) => (
          <div className="item" key={p.id}>
            <div className="grow">
              <div className="t">{p.nombre} <Badge kind={p.estado === 'Activo' ? 'ok' : 'muted'}>{p.estado}</Badge></div>
              <div className="s">{[p.giro, p.ciudad].filter(Boolean).join(' · ')}</div>
              <div className="s">{[p.contacto, p.telefono && <a key="t" href={'tel:' + p.telefono}>{p.telefono}</a>, p.correo && <a key="c" href={'mailto:' + p.correo}>{p.correo}</a>].filter(Boolean).reduce((acc, x, i) => (i ? [...acc, ' · ', x] : [x]), [])}</div>
            </div>
            {isAdmin && (
              <>
                <button className="btn icon ghost" onClick={() => setF({ ...p })}><Pencil size={17} /></button>
                <button className="btn icon ghost danger" onClick={() => borrar(p)}><Trash2 size={17} /></button>
              </>
            )}
          </div>
        ))}
      </div>
      {f && (
        <Modal title={f.id ? 'Editar proveedor' : 'Nuevo proveedor'} onClose={() => setF(null)}
          footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" onClick={guardar}>Guardar</button></>}>
          <Field label="Nombre *"><input className="input" value={f.nombre} onChange={set('nombre')} /></Field>
          <div className="grid g2">
            <Field label="Giro / qué vende"><input className="input" value={f.giro} onChange={set('giro')} /></Field>
            <Field label="Estado"><Select value={f.estado} onChange={(v) => setF({ ...f, estado: v })} options={['Activo', 'Inactivo']} /></Field>
            <Field label="Contacto"><input className="input" value={f.contacto} onChange={set('contacto')} /></Field>
            <Field label="Teléfono"><input className="input" type="tel" value={f.telefono} onChange={set('telefono')} /></Field>
            <Field label="Correo"><input className="input" type="email" value={f.correo} onChange={set('correo')} /></Field>
            <Field label="RFC"><input className="input" value={f.rfc} onChange={set('rfc')} /></Field>
            <Field label="Ciudad"><input className="input" value={f.ciudad} onChange={set('ciudad')} /></Field>
            <Field label="Dirección"><input className="input" value={f.direccion} onChange={set('direccion')} /></Field>
          </div>
          <Field label="Notas"><textarea className="input" value={f.notas} onChange={set('notas')} /></Field>
        </Modal>
      )}
    </>
  );
}
