import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightCircle, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, Field, Modal, PageHead, Select, useToast } from '../components/UI.jsx';
import { addDays, errMsg, fmtFecha, hoyLocal, money, vacioNull } from '../lib/util.js';

const ESTADOS = ['Borrador', 'Enviada', 'Aceptada', 'Rechazada'];
const kind = (e) => ({ Borrador: 'muted', Enviada: 'info', Aceptada: 'ok', Rechazada: 'bad' }[e]);
const VACIA = { cliente_id: '', equipo_id: '', fecha: hoyLocal(), vigencia_dias: 15, estado: 'Borrador', descuento_pct: 0, iva_pct: 16, items: [{ desc: '', cant: 1, precio: 0 }], notas: '' };

export const totales = (c) => {
  const sub = (c.items || []).reduce((a, i) => a + (Number(i.cant) || 0) * (Number(i.precio) || 0), 0);
  const desc = sub * ((Number(c.descuento_pct) || 0) / 100);
  const base = sub - desc;
  const iva = base * ((Number(c.iva_pct) || 0) / 100);
  return { sub, desc, base, iva, total: base + iva };
};

export default function Cotizaciones() {
  const { d, save, remove, cliente, clienteMap, equipoTxt, config } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState(null);
  const [imprimir, setImprimir] = useState(null);
  const [estado, setEstado] = useState('');

  const lista = d.cotizaciones.filter((c) => !estado || c.estado === estado);

  const upItem = (i, k, v) => setF({ ...f, items: f.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const guardar = async () => {
    if (!f.cliente_id) return toast('Elige el cliente', 'err');
    const items = f.items.filter((i) => i.desc?.trim());
    if (!items.length) return toast('Agrega al menos un concepto', 'err');
    const t = totales({ ...f, items });
    try {
      const { id, created_at, updated_at, orden_id, ...rest } = f;
      await save('cotizaciones', {
        ...rest, items, equipo_id: vacioNull(f.equipo_id), vigencia_dias: Number(f.vigencia_dias) || 15,
        descuento_pct: Number(f.descuento_pct) || 0, iva_pct: Number(f.iva_pct) || 0, subtotal: t.base, total: t.total,
      }, id);
      toast('Cotización guardada');
      setF(null);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const convertir = async (c) => {
    if (!c.equipo_id) return toast('Para crear la orden, edita la cotización y elige el equipo', 'err');
    if (!window.confirm('¿Crear una orden de servicio a partir de ' + c.id + '?')) return;
    try {
      const o = await save('ordenes', {
        cliente_id: c.cliente_id, equipo_id: c.equipo_id, tipo_servicio: 'Mantenimiento Correctivo',
        problema: `Según cotización ${c.id}. ${c.notas || ''}`.trim(), cotizacion_id: c.id,
      }, null, 'id');
      await save('cotizaciones', { orden_id: o.id, estado: 'Aceptada' }, c.id);
      toast('Orden creada: ' + o.id);
      nav('/ordenes/' + o.id);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const borrar = async (c) => {
    if (!window.confirm('¿Eliminar ' + c.id + '?')) return;
    try { await remove('cotizaciones', c.id); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const imprimirCot = (c) => {
    setImprimir(c);
    setTimeout(() => window.print(), 200);
  };

  const t = f ? totales(f) : null;
  const eqs = f ? d.equipos.filter((e) => e.cliente_id === f.cliente_id) : [];

  return (
    <>
      <div className="screen-only">
        <PageHead title="Cotizaciones">
          <button className="btn primary" onClick={() => setF({ ...VACIA, items: [{ desc: '', cant: 1, precio: 0 }] })}><Plus size={18} /> Nueva cotización</button>
        </PageHead>
        <div className="filters"><Select value={estado} onChange={setEstado} placeholder="Todos los estados" options={ESTADOS} /></div>
        <div className="card flush">
          {lista.length === 0 && <Empty>No hay cotizaciones</Empty>}
          {lista.map((c) => (
            <div className="item" key={c.id}>
              <div className="grow" onClick={() => setF({ ...c, items: c.items?.length ? c.items : [{ desc: '', cant: 1, precio: 0 }], equipo_id: c.equipo_id || '' })}>
                <div className="t">{c.id} · {cliente(c.cliente_id)} <Badge kind={kind(c.estado)}>{c.estado}</Badge></div>
                <div className="s">{fmtFecha(c.fecha)} · vigencia {c.vigencia_dias} días{c.equipo_id ? ' · ' + equipoTxt(c.equipo_id) : ''}{c.orden_id ? ' · ' + c.orden_id : ''}</div>
              </div>
              <b className="mono">{money(c.total)}</b>
              <button className="btn icon ghost" title="Imprimir / PDF" onClick={() => imprimirCot(c)}><Printer size={17} /></button>
              {!c.orden_id && c.estado !== 'Rechazada' && <button className="btn icon ghost" title="Convertir en orden" onClick={() => convertir(c)}><ArrowRightCircle size={18} /></button>}
              <button className="btn icon ghost danger" onClick={() => borrar(c)}><Trash2 size={17} /></button>
            </div>
          ))}
        </div>
      </div>

      {imprimir && (() => {
        const c = imprimir;
        const x = totales(c);
        return (
          <div className="print-only rpt">
            <div className="hd">
              <div><h1>COTIZACIÓN {c.id}</h1><div>Fecha {fmtFecha(c.fecha)} · Vigencia hasta {fmtFecha(addDays(c.fecha, Number(c.vigencia_dias) || 0))}</div></div>
              <div style={{ textAlign: 'right' }}><img src="/logo.png" alt="" style={{ height: 52 }} /><div><b>{config?.nombre_comercial}</b></div>
                <div style={{ fontSize: '9pt' }}>{[config?.rfc && 'RFC ' + config.rfc, config?.telefono, config?.correo].filter(Boolean).join(' · ')}</div></div>
            </div>
            <p><b>Cliente:</b> {clienteMap[c.cliente_id]?.nombre}{c.equipo_id ? ' · Equipo: ' + equipoTxt(c.equipo_id) : ''}</p>
            <table>
              <thead><tr><th>Concepto</th><th style={{ width: 60 }}>Cant.</th><th style={{ width: 110 }}>P. unitario</th><th style={{ width: 110 }}>Importe</th></tr></thead>
              <tbody>{(c.items || []).map((i, k) => <tr key={k}><td>{i.desc}</td><td>{i.cant}</td><td>{money(i.precio)}</td><td>{money((Number(i.cant) || 0) * (Number(i.precio) || 0))}</td></tr>)}</tbody>
            </table>
            <div style={{ textAlign: 'right' }}>
              {x.desc > 0 && <div>Descuento ({c.descuento_pct}%): -{money(x.desc)}</div>}
              <div>Subtotal: {money(x.base)}</div><div>IVA ({c.iva_pct}%): {money(x.iva)}</div><h3 style={{ border: 0 }}>Total: {money(x.total)}</h3>
            </div>
            {c.notas && <p><b>Notas:</b> {c.notas}</p>}
          </div>
        );
      })()}

      {f && (
        <Modal wide title={f.id ? 'Editar ' + f.id : 'Nueva cotización'} onClose={() => setF(null)}
          footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" onClick={guardar}>Guardar</button></>}>
          <div className="grid g2">
            <Field label="Cliente *"><Select value={f.cliente_id} onChange={(v) => setF({ ...f, cliente_id: v, equipo_id: '' })} placeholder="— Elegir —" options={d.clientes.map((c) => ({ value: c.id, label: c.nombre }))} /></Field>
            <Field label="Equipo (necesario para crear la orden)"><Select value={f.equipo_id} onChange={(v) => setF({ ...f, equipo_id: v })} placeholder="— Ninguno —" options={eqs.map((e) => ({ value: e.id, label: `${e.marca} ${e.modelo} · ${e.serie}` }))} /></Field>
            <Field label="Fecha"><input className="input" type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Field>
            <Field label="Vigencia (días)"><input className="input" type="number" min="1" value={f.vigencia_dias} onChange={(e) => setF({ ...f, vigencia_dias: e.target.value })} /></Field>
            <Field label="Estado"><Select value={f.estado} onChange={(v) => setF({ ...f, estado: v })} options={ESTADOS} /></Field>
          </div>
          <h3 className="mb">Conceptos</h3>
          {f.items.map((i, k) => (
            <div className="row mb" key={k}>
              <input className="input grow" placeholder="Descripción" value={i.desc} onChange={(e) => upItem(k, 'desc', e.target.value)} />
              <input className="input" style={{ width: 70 }} type="number" min="0" value={i.cant} onChange={(e) => upItem(k, 'cant', e.target.value)} />
              <input className="input" style={{ width: 110 }} type="number" min="0" step="0.01" value={i.precio} onChange={(e) => upItem(k, 'precio', e.target.value)} />
              <button className="btn icon ghost danger" onClick={() => setF({ ...f, items: f.items.filter((_, j) => j !== k) })}><Trash2 size={16} /></button>
            </div>
          ))}
          <button className="btn sm" onClick={() => setF({ ...f, items: [...f.items, { desc: '', cant: 1, precio: 0 }] })}><Plus size={15} /> Agregar concepto</button>
          <div className="grid g2 mt">
            <Field label="Descuento %"><input className="input" type="number" min="0" max="100" value={f.descuento_pct} onChange={(e) => setF({ ...f, descuento_pct: e.target.value })} /></Field>
            <Field label="IVA %"><input className="input" type="number" min="0" value={f.iva_pct} onChange={(e) => setF({ ...f, iva_pct: e.target.value })} /></Field>
          </div>
          <div className="right mono"><div className="muted">Subtotal {money(t.base)} · IVA {money(t.iva)}</div><h2>Total {money(t.total)}</h2></div>
          <Field label="Notas / condiciones"><textarea className="input" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
