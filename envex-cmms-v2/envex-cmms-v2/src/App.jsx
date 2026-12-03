import { Navigate, Route, Routes } from 'react-router-dom';
import { configured } from './lib/supabase.js';
import { AuthProvider, useAuth } from './context/Auth.jsx';
import { DataProvider, useData } from './context/Data.jsx';
import { ToastProvider } from './components/UI.jsx';
import Layout from './components/Layout.jsx';
import Login, { ConfigFaltante, Pendiente, Splash } from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Clientes from './pages/Clientes.jsx';
import Equipos from './pages/Equipos.jsx';
import EquipoDetalle from './pages/EquipoDetalle.jsx';
import Ordenes from './pages/Ordenes.jsx';
import OrdenDetalle from './pages/OrdenDetalle.jsx';
import Calendario from './pages/Calendario.jsx';
import Proveedores from './pages/Proveedores.jsx';
import Cotizaciones from './pages/Cotizaciones.jsx';
import Usuarios from './pages/Usuarios.jsx';
import Ajustes from './pages/Ajustes.jsx';

function Rutas() {
  const { isAdmin } = useAuth();
  const { ready } = useData();
  if (!ready) return <Splash />;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/equipos" element={<Equipos />} />
        <Route path="/equipos/:id" element={<EquipoDetalle />} />
        <Route path="/ordenes" element={<Ordenes />} />
        <Route path="/ordenes/:id" element={<OrdenDetalle />} />
        <Route path="/calendario" element={<Calendario />} />
        <Route path="/proveedores" element={<Proveedores />} />
        <Route path="/cotizaciones" element={isAdmin ? <Cotizaciones /> : <Navigate to="/" replace />} />
        <Route path="/usuarios" element={isAdmin ? <Usuarios /> : <Navigate to="/" replace />} />
        <Route path="/ajustes" element={<Ajustes />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

function Puerta() {
  const { session, profile } = useAuth();
  if (session === undefined || (session && profile === undefined)) return <Splash />;
  if (!session) return <Login />;
  if (!profile?.activo) return <Pendiente />;
  return (
    <DataProvider>
      <Rutas />
    </DataProvider>
  );
}

export default function App() {
  if (!configured) return <ConfigFaltante />;
  return (
    <ToastProvider>
      <AuthProvider>
        <Puerta />
      </AuthProvider>
    </ToastProvider>
  );
}
