import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Building2, Stethoscope, ClipboardList, CalendarDays, Truck, FileText, UserCog,
  Settings, Search, Bell, LogOut, Menu, WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/Auth.jsx';
import { useData } from '../context/Data.jsx';
import { supabase } from '../lib/supabase.js';
import { fmtFechaHora, norm } from '../lib/util.js';

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); };
  }, []);
  return on;
}

function BuscadorGlobal() {
  const { d, cliente } = useData();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  const res = useMemo(() => {
    const n = norm(q.trim());
    if (n.length < 2) return null;
    const lim = (a) => a.slice(0, 6);
    return {
      Clientes: lim(d.clientes.filter((c) => norm(c.nombre + ' ' + c.id + ' ' + c.contacto).includes(n))).map((c) => ({
        to: '/clientes?q=' + encodeURIComponent(c.nombre), t: c.nombre, s: c.id,
      })),
      Equipos: lim(
        d.equipos.filter((e) => norm([e.id, e.marca, e.modelo, e.serie, e.inv_cliente, e.tipo, e.servicio].join(' ')).includes(n))
      ).map((e) => ({ to: '/equipos/' + e.id, t: `${e.marca} ${e.modelo}`, s: `${e.id} · ${cliente(e.cliente_id)} · S/N ${e.serie}` })),
      Órdenes: lim(d.ordenes.filter((o) => norm(o.id + ' ' + o.problema + ' ' + o.trabajo).includes(n))).map((o) => ({
        to: '/ordenes/' + o.id, t: o.id, s: `${o.tipo_servicio} · ${o.estado}`,
      })),
    };
  }, [q, d, cliente]);

  const total = res ? Object.values(res).reduce((a, b) => a + b.length, 0) : 0;
  return (
    <div className="search" ref={ref}>
      <Search size={18} />
      <input className="input" placeholder="Buscar equipo, serie, cliente u orden…" value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && res && (
        <div className="results">
          {total === 0 && <div className="empty small">Sin resultados</div>}
          {Object.entries(res).map(([g, items]) =>
            items.length ? (
              <div key={g}>
                <div className="grp">{g}</div>
                {items.map((r, i) => (
                  <a key={i} href={'#' + r.to} onClick={() => { setOpen(false); setQ(''); }}>
                    <b>{r.t}</b><div className="small muted">{r.s}</div>
                  </a>
                ))}
              </div>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}

function Campana() {
  const { d, reload } = useData();
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef(null);
  useEffect(() => {
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);
  const leidas = useMemo(() => new Set(d.lecturas.map((l) => l.notificacion_id)), [d.lecturas]);
  const lista = d.notificaciones.slice(0, 40);
  const sinLeer = lista.filter((n) => !leidas.has(n.id));

  const marcar = async (ids) => {
    if (!ids.length) return;
    await supabase.from('lecturas').upsert(ids.map((id) => ({ notificacion_id: id, user_id: profile.id })), { ignoreDuplicates: true });
    reload();
  };
  return (
    <div className="bell" ref={ref}>
      <button className="btn ghost icon" onClick={() => setOpen(!open)} aria-label="Notificaciones">
        <Bell size={20} />
        {sinLeer.length > 0 && <span className="dot">{sinLeer.length > 9 ? '9+' : sinLeer.length}</span>}
      </button>
      {open && (
        <div className="panel">
          <div className="row" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
            <b className="grow">Notificaciones</b>
            {sinLeer.length > 0 && <button className="btn sm ghost" onClick={() => marcar(sinLeer.map((n) => n.id))}>Marcar leídas</button>}
          </div>
          {lista.length === 0 && <div className="empty small">Sin notificaciones</div>}
          {lista.map((n) => (
            <div key={n.id} className={'item' + (leidas.has(n.id) ? '' : ' unread')}
              onClick={() => { marcar([n.id]); setOpen(false); if (n.ref) nav(n.ref); }}>
              <div className="grow">
                <div className="t small">{n.titulo}</div>
                <div className="s">{n.detalle}</div>
                <div className="s">{fmtFechaHora(n.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { profile, isAdmin, signOut } = useAuth();
  const { error } = useData();
  const [menu, setMenu] = useState(false);
  const online = useOnline();
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);

  const items = [
    { to: '/', icon: LayoutDashboard, t: 'Inicio', end: true },
    { to: '/ordenes', icon: ClipboardList, t: 'Órdenes' },
    { to: '/equipos', icon: Stethoscope, t: 'Equipos' },
    { to: '/clientes', icon: Building2, t: 'Clientes' },
    { to: '/calendario', icon: CalendarDays, t: 'Calendario' },
    { to: '/proveedores', icon: Truck, t: 'Proveedores' },
    ...(isAdmin ? [{ to: '/cotizaciones', icon: FileText, t: 'Cotizaciones' }, { to: '/usuarios', icon: UserCog, t: 'Usuarios' }] : []),
    { to: '/ajustes', icon: Settings, t: isAdmin ? 'Ajustes' : 'Mi cuenta' },
  ];
  const bottom = items.filter((i) => ['/', '/ordenes', '/equipos', '/calendario'].includes(i.to));

  return (
    <div className="app">
      <aside className={'sidebar' + (menu ? ' open' : '')}>
        <div className="brand">
          <img src="/logo.png" alt="ENVEX" />
          <div><b>ENVEX</b><span>Biomédica · CMMS</span></div>
        </div>
        <nav className="nav">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <i.icon size={19} /> {i.t}
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <div className="small"><b>{profile.nombre}</b></div>
          <div className="small muted">{profile.rol === 'admin' ? 'Administrador' : 'Ingeniero'}</div>
          <button className="btn sm ghost mt" onClick={signOut}><LogOut size={16} /> Cerrar sesión</button>
        </div>
      </aside>
      <div className={'scrim' + (menu ? ' open' : '')} onClick={() => setMenu(false)} />
      <div className="main">
        <header className="topbar">
          <button className="btn ghost icon menu-btn" onClick={() => setMenu(true)} aria-label="Menú"><Menu size={22} /></button>
          <BuscadorGlobal />
          <div className="grow" />
          <Campana />
        </header>
        <main className="content">
          {!online && (
            <div className="banner"><WifiOff size={18} /> Sin conexión: puedes consultar lo ya cargado, pero no guardar cambios hasta recuperar internet.</div>
          )}
          {error && <div className="banner bad">No se pudieron cargar algunos datos: {error}</div>}
          {children}
        </main>
      </div>
      <nav className="bottomnav">
        {bottom.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <i.icon size={22} />{i.t}
          </NavLink>
        ))}
        <a href="#menu" onClick={(e) => { e.preventDefault(); setMenu(true); }}><Menu size={22} />Más</a>
      </nav>
    </div>
  );
}
