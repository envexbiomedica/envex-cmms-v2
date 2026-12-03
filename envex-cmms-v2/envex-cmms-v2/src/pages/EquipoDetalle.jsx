import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { ArrowLeft, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, useToast } from '../components/UI.jsx';
import { EquipoForm } from './Equipos.jsx';
import { diasHasta, errMsg, fmtFecha, kindEquipo, kindOrden } from '../lib/util.js';

const Dato = ({ t, v }) => (
  <div>
    <div className="small muted">{t}</div>
    <div>{v || v === 0 ? v : '—'}</div>
  </div>
);

export default function EquipoDetalle() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { d, equipoMap, cliente, ingeniero, remove, config } = useData();
  const toast = useToast();
  const nav = useNavigate();
  const e = equipoMap[id];
  const [qr, setQr] = useState('');
  const [edit, setEdit] = useState(false);

  // El QR lleva la dirección de esta misma pantalla: al escanearlo abre la hoja de vida.
  const url = window.location.origin + window.location.pathname + '#/equipos/' + id;
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(setQr).catch(() => {});
  }, [url]);

  if (!e) return <div className="card"><Empty>Equipo no encontrado. <Link to="/equipos">Volver</Link></Empty></div>;

  const ords = d.ordenes.filter((o) => o.equipo_id === id);
  const dd = diasHasta(e.prox_mp);

  const etiqueta = () => {
    const w = window.open('', '_blank', 'width=420,height=520');
    if (!w) return toast('Permite ventanas emergentes para imprimir la etiqueta', 'err');
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    w.document.write(`<html><head><title>Etiqueta ${esc(e.id)}</title><style>
      body{font-family:Arial,sans-serif;text-align:center;margin:0;padding:12px}
      .e{display:inline-block;border:2px solid #0047AB;border-radius:8px;padding:10px 14px;width:260px}
      img.q{width:180px;height:180px}.n{font-weight:700;font-size:15px;color:#0047AB}.s{font-size:11px;color:#333}
    </style></head><body><div class="e"><div class="n">${esc(config?.nombre_comercial || 'ENVEX BIOMÉDICA')}</div>
    <img class="q" src="${qr}"/><div class="n">${esc(e.id)}</div>
    <div class="s">${esc(e.marca)} ${esc(e.modelo)}</div><div class="s">S/N ${esc(e.serie)}</div></div>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`);
    w.document.close();
  };

  const borrar = async () => {
    if (!window.confirm('¿Eliminar este equipo? Si tiene órdenes no se podrá; en ese caso márcalo "Dado de Baja".')) return;
    try { await remove('equipos', id); toast('Equipo eliminado'); nav('/equipos'); } catch (er) { toast(errMsg(er), 'err'); }
  };

  return (
    <>
      <div className="pagehead">
        <button className="btn ghost icon" onClick={() => nav(-1)} aria-label="Volver"><ArrowLeft size={20} /></button>
        <h1>{e.marca} {e.modelo}</h1>
        <Badge kind={kindEquipo(e.estado)}>{e.estado}</Badge>
        <button className="btn primary" onClick={() => nav(`/ordenes?nueva=1&equipo=${e.id}`)}><Plus size={18} /> Nueva orden</button>
        {isAdmin && <button className="btn icon" onClick={() => setEdit(true)} aria-label="Editar"><Pencil size={18} /></button>}
        {isAdmin && <button className="btn icon danger" onClick={borrar} aria-label="Eliminar"><Trash2 size={18} /></button>}
      </div>

      <div className="grid g2 mb">
        <div className="card">
          <h2>Hoja de vida</h2>
          <div className="grid g2">
            <Dato t="ID ENVEX" v={e.id} />
            <Dato t="Cliente" v={cliente(e.cliente_id)} />
            <Dato t="Tipo" v={e.tipo} />
            <Dato t="N° de serie" v={e.serie} />
            <Dato t="Inventario del cliente" v={e.inv_cliente} />
            <Dato t="Servicio / área" v={e.servicio} />
            <Dato t="Ubicación" v={e.habitacion} />
            <Dato t="Alimentación" v={e.alimentacion} />
            <Dato t="Riesgo" v={e.riesgo} />
            <Dato t="Año" v={e.ano} />
            <Dato t="Vida útil" v={e.vida_util} />
            <Dato t="Responsable" v={e.depto_resp} />
          </div>
          {e.descripcion && <p className="small muted" style={{ marginBottom: 0 }}>{e.descripcion}</p>}
        </div>
        <div className="card">
          <h2>Mantenimiento y calibración</h2>
          <div className="grid g2">
            <Dato t="Frecuencia MP" v={e.frec_mp ? e.frec_mp + ' días' : ''} />
            <div>
              <div className="small muted">Próximo MP</div>
              <div>{fmtFecha(e.prox_mp)} {dd !== null && <Badge kind={dd < 0 ? 'bad' : dd <= 30 ? 'warn' : 'ok'}>{dd < 0 ? `vencido ${-dd} d` : `en ${dd} d`}</Badge>}</div>
            </div>
            <Dato t="Última calibración" v={fmtFecha(e.fecha_calib)} />
            <Dato t="Próxima calibración" v={fmtFecha(e.prox_calib)} />
          </div>
          <div className="row mt" style={{ alignItems: 'flex-start' }}>
            {qr && <img src={qr} alt={'QR ' + e.id} width={120} height={120} />}
            <div>
              <div className="small muted">Pega este código en el equipo: al escanearlo abre esta hoja de vida.</div>
              <button className="btn sm mt" onClick={etiqueta} disabled={!qr}><Printer size={16} /> Imprimir etiqueta</button>
            </div>
          </div>
        </div>
      </div>

      <div className="card flush">
        <h2 style={{ padding: '14px 16px 0' }}>Historial de servicios ({ords.length})</h2>
        {ords.length === 0 && <Empty>Este equipo aún no tiene órdenes</Empty>}
        {ords.map((o) => (
          <div className="item" key={o.id} onClick={() => nav('/ordenes/' + o.id)}>
            <div className="grow">
              <div className="t">{o.id} · {o.tipo_servicio}</div>
              <div className="s">{fmtFecha(o.fecha_cierre || o.fecha_programada || o.fecha_solicitud)} · {ingeniero(o.especialista_id)} · {o.problema?.slice(0, 80)}</div>
            </div>
            <Badge kind={kindOrden(o.estado)}>{o.estado}</Badge>
          </div>
        ))}
      </div>
      {edit && <EquipoForm inicial={{ ...e }} onClose={() => setEdit(false)} />}
    </>
  );
}
