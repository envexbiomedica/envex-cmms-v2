import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { Badge, Empty, PageHead } from '../components/UI.jsx';
import { ABIERTAS, diasHasta, fmtFecha, hoyLocal, kindOrden, kindPrioridad } from '../lib/util.js';

export default function Dashboard() {
  const { profile, isAdmin } = useAuth();
  const { d, config, cliente, equipoTxt, ingeniero } = useData();
  const nav = useNavigate();
  const hoy = hoyLocal();

  const vivos = d.equipos.filter((e) => e.estado !== 'Dado de Baja');
  const abiertas = d.ordenes.filter((o) => ABIERTAS.includes(o.estado));
  const mias = isAdmin ? abiertas : abiertas.filter((o) => o.especialista_id === profile.id);
  const atrasadas = abiertas.filter((o) => o.fecha_programada && o.fecha_programada < hoy);
  const urgentes = abiertas.filter((o) => o.prioridad === 'Urgente');
  const mpVencido = vivos.filter((e) => e.prox_mp && e.prox_mp < hoy);
  const mpProximo = vivos.filter((e) => e.prox_mp && e.prox_mp >= hoy && diasHasta(e.prox_mp) <= 30);
  const calVencida = vivos.filter((e) => e.prox_calib && e.prox_calib < hoy);
  const fuera = vivos.filter((e) => e.estado === 'Fuera de Servicio' || e.estado === 'En reparación');
  const eventos = d.eventos.filter((e) => e.fecha >= hoy).slice(0, 5);

  const diasResp = config?.ultimo_respaldo ? Math.floor((Date.now() - new Date(config.ultimo_respaldo).getTime()) / 864e5) : null;
  const avisoRespaldo = isAdmin && (diasResp === null || diasResp > 30);

  const Kpi = ({ n, t, to, kind = '' }) => (
    <div className={'card kpi ' + kind} onClick={() => nav(to)}>
      <b>{n}</b>
      <span>{t}</span>
    </div>
  );

  return (
    <>
      <PageHead title={'Hola, ' + (profile.nombre || '').split(' ')[0]} />
      {avisoRespaldo && (
        <div className="banner">
          <AlertTriangle size={18} />
          <span className="grow">
            {diasResp === null ? 'Aún no has hecho un respaldo.' : `Tu último respaldo fue hace ${diasResp} días.`} El plan gratis de Supabase no incluye copias automáticas.
          </span>
          <button className="btn sm" onClick={() => nav('/ajustes?tab=respaldo')}>Respaldar ahora</button>
        </div>
      )}
      <div className="grid g4 mb">
        <Kpi n={mias.length} t={isAdmin ? 'Órdenes abiertas' : 'Mis órdenes abiertas'} to="/ordenes?estado=abiertas" />
        <Kpi n={urgentes.length} t="Urgentes" to="/ordenes?prioridad=Urgente" kind={urgentes.length ? 'bad' : 'ok'} />
        <Kpi n={atrasadas.length} t="Órdenes atrasadas" to="/ordenes?estado=abiertas" kind={atrasadas.length ? 'warn' : 'ok'} />
        <Kpi n={mpVencido.length} t="Equipos con MP vencido" to="/equipos?filtro=mp" kind={mpVencido.length ? 'bad' : 'ok'} />
        <Kpi n={mpProximo.length} t="MP en los próximos 30 días" to="/equipos?filtro=mp30" />
        <Kpi n={calVencida.length} t="Calibración vencida" to="/equipos?filtro=calib" kind={calVencida.length ? 'warn' : 'ok'} />
        <Kpi n={fuera.length} t="Equipos fuera de servicio / en reparación" to="/equipos?filtro=fuera" kind={fuera.length ? 'warn' : 'ok'} />
        <Kpi n={vivos.length} t="Equipos activos" to="/equipos" />
      </div>

      <div className="grid g2">
        <div className="card flush">
          <h2 style={{ padding: '14px 16px 0' }}>{isAdmin ? 'Órdenes abiertas' : 'Mis órdenes'}</h2>
          {mias.length === 0 && <Empty>Nada pendiente 🎉</Empty>}
          {mias.slice(0, 8).map((o) => (
            <div className="item" key={o.id} onClick={() => nav('/ordenes/' + o.id)}>
              <div className="grow">
                <div className="t">{o.id} · {equipoTxt(o.equipo_id)}</div>
                <div className="s">{cliente(o.cliente_id)} · {o.tipo_servicio}{isAdmin ? ' · ' + ingeniero(o.especialista_id) : ''}</div>
              </div>
              <div className="right">
                <Badge kind={kindPrioridad(o.prioridad)}>{o.prioridad}</Badge>
                <div className="s small muted">{o.fecha_programada ? fmtFecha(o.fecha_programada) : ''}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="card flush">
          <h2 style={{ padding: '14px 16px 0' }}>Mantenimientos preventivos por vencer</h2>
          {mpVencido.length + mpProximo.length === 0 && <Empty>Sin mantenimientos próximos</Empty>}
          {[...mpVencido, ...mpProximo]
            .sort((a, b) => a.prox_mp.localeCompare(b.prox_mp))
            .slice(0, 8)
            .map((e) => {
              const dd = diasHasta(e.prox_mp);
              return (
                <div className="item" key={e.id} onClick={() => nav('/equipos/' + e.id)}>
                  <div className="grow">
                    <div className="t">{e.marca} {e.modelo}</div>
                    <div className="s">{cliente(e.cliente_id)} · {e.servicio || e.id}</div>
                  </div>
                  <Badge kind={dd < 0 ? 'bad' : dd <= 7 ? 'warn' : 'info'}>
                    {dd < 0 ? `Vencido ${-dd} d` : dd === 0 ? 'Hoy' : `En ${dd} d`}
                  </Badge>
                </div>
              );
            })}
        </div>

        <div className="card flush">
          <h2 style={{ padding: '14px 16px 0' }}>Próximos eventos</h2>
          {eventos.length === 0 && <Empty>Sin eventos programados</Empty>}
          {eventos.map((e) => (
            <div className="item" key={e.id} onClick={() => nav('/calendario')}>
              <div className="grow">
                <div className="t">{e.titulo}</div>
                <div className="s">{fmtFecha(e.fecha)} {String(e.hora).slice(0, 5)} · {e.tipo}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
