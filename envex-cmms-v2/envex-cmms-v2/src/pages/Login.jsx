import { useState } from 'react';
import { useAuth } from '../context/Auth.jsx';

export function ConfigFaltante() {
  return (
    <div className="login">
      <div className="box">
        <h2>Falta conectar la base de datos</h2>
        <p className="muted">
          La app no encontró las variables <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>.
          Agrégalas en Vercel/Cloudflare (Settings → Environment Variables) y vuelve a desplegar. La guía paso a paso está en el README.
        </p>
      </div>
    </div>
  );
}

export function Splash() {
  return (
    <div className="login">
      <img src="/logo.png" alt="" style={{ width: 90, background: '#fff', borderRadius: 18, padding: 10 }} />
    </div>
  );
}

export function Pendiente() {
  const { signOut, profile } = useAuth();
  return (
    <div className="login">
      <div className="box">
        <img src="/logo.png" alt="ENVEX" />
        <h2 style={{ textAlign: 'center' }}>Cuenta pendiente</h2>
        <p className="muted" style={{ textAlign: 'center' }}>
          {profile
            ? 'Tu usuario existe, pero el administrador aún no lo activa. Pídele que lo apruebe en Usuarios.'
            : 'No se encontró tu perfil. Pide al administrador que revise tu usuario.'}
        </p>
        <button className="btn" style={{ width: '100%' }} onClick={signOut}>Cerrar sesión</button>
      </div>
    </div>
  );
}

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { error } = await signIn(email.trim(), pass);
    if (error) setErr(/invalid login/i.test(error.message) ? 'Correo o contraseña incorrectos' : error.message);
    setBusy(false);
  };

  return (
    <div className="login">
      <form className="box" onSubmit={enviar}>
        <img src="/logo.png" alt="ENVEX" />
        <h2 style={{ textAlign: 'center', marginBottom: 4 }}>ENVEX CMMS</h2>
        <p className="muted small" style={{ textAlign: 'center', marginTop: 0 }}>Gestión de mantenimiento biomédico</p>
        <div className="field">
          <label>Correo</label>
          <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label>Contraseña</label>
          <input className="input" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} required />
        </div>
        {err && <div className="banner bad">{err}</div>}
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
