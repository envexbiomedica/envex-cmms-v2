# ENVEX CMMS v2

App de mantenimiento biomédico: React + Vite + Supabase (base de datos, login, fotos, tiempo real). Instalable en tablet/celular (PWA).

## Qué incluye
- Login real (Supabase Auth). Roles: **administrador** e **ingeniero**. Sin sesión no se ve ningún dato.
- Seguridad en la base de datos (RLS): el ingeniero solo edita sus órdenes y **no puede ver costos ni cotizaciones**.
- Clientes, equipos (hoja de vida + QR + etiqueta), órdenes (fotos, firma del cliente, refacciones, pruebas, reporte PDF con logo), calendario, proveedores, cotizaciones (→ orden), usuarios, bitácora de cambios, respaldo/restauración, notificaciones, búsqueda global.
- Folios automáticos y sin duplicados (OS-ENVEX-0001…). Al cerrar un preventivo se recalcula solo el próximo MP del equipo.
- Se actualiza en tiempo real entre dispositivos.

## Instalación paso a paso (todo gratis)

### 1. Crear el proyecto en Supabase
1. Entra a https://supabase.com → New project (nombre `envex-cmms-v2`, elige región cercana, guarda la contraseña de la BD).
2. **SQL Editor → New query**, pega TODO `supabase/schema.sql` y pulsa **Run**. Debe terminar sin errores.
3. **Authentication → Providers → Email**: deja activado Email. (Opcional: desactiva "Confirm email" si no quieres correos de confirmación.)
4. **Authentication → Users → Add user → Create new user**: tu correo y contraseña, marca **Auto Confirm User**. **El primer usuario creado queda como administrador.**
5. **Project Settings → API**: copia **Project URL** y la clave **anon public**.

### 2. Subir el código a GitHub (repositorio NUEVO)
Descomprime el .zip, crea un repo nuevo en GitHub (ej. `envex-cmms-v2`) y sube todo el contenido (en GitHub: Add file → Upload files). No subas `.env`.

### 3. Publicar (elige una)
**Cloudflare Pages (recomendado, permite uso comercial):** Workers & Pages → Create → Pages → Connect to Git → tu repo. Build command `npm run build`, output `dist`. En *Environment variables* agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.

**Vercel:** Add New Project → importa el repo (detecta Vite). Agrega las mismas dos variables. Ojo: el plan Hobby de Vercel es para uso no comercial; revisa sus términos vigentes.

Cada cambio que subas a GitHub se publica solo.

### 4. Primer uso
Abre el link, entra con el usuario del paso 1.4. Ve a **Ajustes → Empresa** y llena RFC, teléfono, etc. (salen en los reportes).

### 5. Dar de alta ingenieros
Supabase → Authentication → Users → Add user (con Auto Confirm). Después, en la app: **Usuarios** → editar → ponlo **Activo** (y pon su nombre).

### 6. Instalar en la tablet Android
Abre el link en Chrome → menú ⋮ → **Instalar aplicación**.

### 7. Pasar tus datos de la app anterior
No es automático (el esquema cambió). Opciones: capturar clientes/equipos en la app nueva, o pídeme el script de migración desde tu respaldo de las tablas viejas.

### 8. (Recomendado) Evitar que Supabase pause el proyecto
El plan gratis pausa tras 7 días sin actividad. En GitHub: Settings → Secrets and variables → Actions → agrega `SUPABASE_URL` y `SUPABASE_ANON_KEY`. El archivo `.github/workflows/keepalive.yml` hace un ping cada 3 días. Además usa **Ajustes → Respaldo** una vez al mes (el plan gratis no incluye copias).

## Probar en tu computadora (opcional)
```
npm install
cp .env.example .env   # y pon tus claves
npm run dev
```

## Límites conocidos
- Sin internet se puede abrir la app y ver lo ya cargado, pero **no guardar** (no hay cola de captura sin conexión).
- Las fotos van a Supabase Storage (1 GB gratis); se comprimen antes de subir.
- Cambia/elimina las contraseñas de tu app anterior: estaban en texto plano en el repositorio.
