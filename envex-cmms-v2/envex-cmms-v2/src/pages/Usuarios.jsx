import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { errMsg } from '../lib/util.js';

export default function Usuarios() {
  const { profile } = useAuth();
  const { d, save } = useData();
  const toast = useToast();
  const [f, setF] = useState(null);

  const guardar = async () => {
    try {
      await save('profiles', { nombre: f.nombre, telefono: f.telefono, rol: f.rol, activo: f.activo === true || f.activo === 'true' }, f.id, 'id');
      toast('Usuario actualizado');
      setF(null);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const pendientes = d.profiles.filter((p) => !p.activo);
  return (
    <>
      <PageHead title="Usuarios" />
      <div className="banner info">
        Para dar de alta a un ingeniero: en Supabase entra a <b>Authentication → Users → Add user</b> (correo y contraseña, marca "Auto confirm"). Luego aparecerá aquí como <b>Pendiente</b> y tú lo activas.
      </div>
      {pendientes.length > 0 && <div className="banner">{pendientes.length} usuario(s) pendiente(s) de activar.</div>}
      <div className="card flush">
        {d.profiles.map((p) => (
          <div className="item" key={p.id}>
            <div className="grow">
              <div className="t">{p.nombre} {p.id === profile.id && <span className="muted small">(tú)</span>}</div>
              <div className="s">{p.email}{p.telefono ? ' · ' + p.telefono : ''}</div>
            </div>
            <Badge kind={p.rol === 'admin' ? 'info' : 'muted'}>{p.rol === 'admin' ? 'Administrador' : 'Ingeniero'}</Badge>
            <Badge kind={p.activo ? 'ok' : 'warn'}>{p.activo ? 'Activo' : 'Pendiente / inactivo'}</Badge>
            <button className="btn icon ghost" onClick={() => setF({ ...p })}><Pencil size={17} /></button>
          </div>
        ))}
      </div>
      {f && (
        <Modal title="Editar usuario" onClose={() => setF(null)}
          footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" onClick={guardar}>Guardar</button></>}>
          <Field label="Nombre completo"><input className="input" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Field>
          <Field label="Teléfono"><input className="input" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></Field>
          <Field label="Rol"><Select value={f.rol} onChange={(v) => setF({ ...f, rol: v })} options={[{ value: 'ingeniero', label: 'Ingeniero' }, { value: 'admin', label: 'Administrador' }]} /></Field>
          <Field label="Estado" hint="Un usuario inactivo no puede entrar ni ver datos. Siempre debe quedar al menos un administrador activo.">
            <Select value={String(f.activo)} onChange={(v) => setF({ ...f, activo: v === 'true' })} options={[{ value: 'true', label: 'Activo' }, { value: 'false', label: 'Inactivo' }]} />
          </Field>
        </Modal>
      )}
    </>
  );
}
