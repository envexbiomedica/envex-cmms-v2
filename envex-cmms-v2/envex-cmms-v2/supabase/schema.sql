-- =====================================================================
-- ENVEX CMMS v2 · Esquema completo para Supabase
--
-- CÓMO USARLO:
--   Supabase > SQL Editor > New query > pega TODO este archivo > Run.
--   Es seguro volver a correrlo (usa IF NOT EXISTS / OR REPLACE).
--
-- QUÉ HACE:
--   · Crea las tablas (clientes, equipos, órdenes, proveedores, cotizaciones,
--     eventos, notificaciones, usuarios/perfiles, configuración, bitácora).
--   · Activa seguridad por filas (RLS): el admin ve todo; el ingeniero solo
--     lo que le toca; sin sesión no se ve NADA.
--   · Folios automáticos (OS-ENVEX-0001, ENVEX-EB-0001, CLI-0001, COT-0001).
--   · Al cerrar una orden actualiza el equipo (próximo MP / calibración).
--   · Crea notificaciones automáticas (orden asignada, evento, orden cerrada).
--   · El PRIMER usuario que se cree en Authentication queda como administrador.
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. Secuencias para folios ---------------------------------------------
create sequence if not exists public.seq_clientes     start 1;
create sequence if not exists public.seq_equipos      start 1;
create sequence if not exists public.seq_ordenes      start 1;
create sequence if not exists public.seq_cotizaciones start 1;
create sequence if not exists public.seq_proveedores  start 1;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- 2. Perfiles (uno por usuario de Authentication) -----------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  nombre      text not null default '',
  telefono    text not null default '',
  rol         text not null default 'ingeniero' check (rol in ('admin','ingeniero')),
  activo      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin' and activo)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and activo)
$$;

-- Al crear un usuario en Authentication se crea su perfil.
-- El primero queda como admin activo; los demás quedan "pendientes" hasta que
-- el admin los apruebe en la pantalla Usuarios.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare es_primero boolean;
begin
  select not exists (select 1 from public.profiles) into es_primero;
  insert into public.profiles (id, email, nombre, rol, activo)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(new.email, '@', 1)),
    case when es_primero then 'admin' else 'ingeniero' end,
    es_primero
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un usuario normal solo puede cambiar su nombre y teléfono.
-- Siempre debe quedar al menos un administrador activo.
create or replace function public.fn_profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.rol    := old.rol;
    new.activo := old.activo;
    new.email  := old.email;
    new.id     := old.id;
  end if;
  if old.rol = 'admin' and old.activo and (new.rol <> 'admin' or not new.activo) then
    if not exists (select 1 from public.profiles where rol = 'admin' and activo and id <> old.id) then
      raise exception 'Debe quedar al menos un administrador activo';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.fn_profiles_guard();

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 3. Clientes ------------------------------------------------------------
create table if not exists public.clientes (
  id          text primary key default ('CLI-' || lpad(nextval('public.seq_clientes')::text, 4, '0')),
  nombre      text not null,
  tipo        text not null default 'Hospital',
  rfc         text not null default '',
  estado      text not null default 'Activo' check (estado in ('Activo','Inactivo')),
  contacto    text not null default '',
  telefono    text not null default '',
  correo      text not null default '',
  direccion   text not null default '',
  ciudad      text not null default '',
  estado_ub   text not null default '',
  notas       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ix_clientes_nombre on public.clientes (nombre);

-- 4. Proveedores ----------------------------------------------------------
create table if not exists public.proveedores (
  id          text primary key default ('PRV-' || lpad(nextval('public.seq_proveedores')::text, 4, '0')),
  nombre      text not null,
  giro        text not null default '',
  contacto    text not null default '',
  telefono    text not null default '',
  correo      text not null default '',
  rfc         text not null default '',
  ciudad      text not null default '',
  direccion   text not null default '',
  notas       text not null default '',
  estado      text not null default 'Activo' check (estado in ('Activo','Inactivo')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 5. Equipos --------------------------------------------------------------
create table if not exists public.equipos (
  id             text primary key default ('ENVEX-EB-' || lpad(nextval('public.seq_equipos')::text, 4, '0')),
  inventario     text not null default 'cliente' check (inventario in ('cliente','envex')),
  cliente_id     text references public.clientes(id) on update cascade on delete restrict,
  marca          text not null,
  modelo         text not null,
  tipo           text not null default '',
  serie          text not null default 'S/N',
  inv_cliente    text not null default 'S/N',
  servicio       text not null default '',
  habitacion     text not null default '',
  estado         text not null default 'Funcionando'
                 check (estado in ('Funcionando','En reparación','En observación','Fuera de Servicio','Dado de Baja')),
  alimentacion   text not null default '110V',
  depto_resp     text not null default 'Ingeniería Biomédica',
  riesgo         text not null default 'Medio',
  ano            text not null default '',
  descripcion    text not null default '',
  frec_mp        integer default 180,
  prox_mp        date,
  fecha_calib    date,
  resultado_calib text not null default 'Sin registro',
  prox_calib     date,
  vida_util      text not null default '',
  extra          jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint ck_equipo_cliente check (inventario <> 'cliente' or cliente_id is not null)
);
create index if not exists ix_equipos_cliente on public.equipos (cliente_id);
create index if not exists ix_equipos_prox_mp on public.equipos (prox_mp);
create index if not exists ix_equipos_prox_calib on public.equipos (prox_calib);
-- No repetir el N° de inventario del cliente dentro del mismo cliente (S/N sí se puede repetir)
create unique index if not exists ux_equipos_inv_cliente
  on public.equipos (cliente_id, lower(inv_cliente))
  where inventario = 'cliente' and coalesce(inv_cliente, '') not in ('', 'S/N');

-- 6. Órdenes de servicio ----------------------------------------------------
create table if not exists public.ordenes (
  id               text primary key default ('OS-ENVEX-' || lpad(nextval('public.seq_ordenes')::text, 4, '0')),
  uid              uuid not null unique default gen_random_uuid(),
  cliente_id       text not null references public.clientes(id) on update cascade on delete restrict,
  equipo_id        text not null references public.equipos(id) on update cascade on delete restrict,
  especialista_id  uuid references public.profiles(id) on delete set null,
  prioridad        text not null default 'Media' check (prioridad in ('Baja','Media','Alta','Urgente')),
  estado           text not null default 'Abierta' check (estado in ('Abierta','En proceso','En espera','Cerrada','Cancelada')),
  tipo_servicio    text not null default 'Mantenimiento Preventivo',
  fecha_solicitud  date not null default current_date,
  fecha_programada date,
  fecha_cierre     date,
  estado_equipo    text not null default 'Funcionando',
  problema         text not null default '',
  causa            text not null default '',
  trabajo          text not null default '',
  observaciones    text not null default '',
  motivo_cancel    text not null default '',
  refacciones      jsonb not null default '[]'::jsonb,
  pruebas          jsonb not null default '[]'::jsonb,
  hora_inicio      time,
  hora_fin         time,
  condicion_final  text not null default '',
  calibracion      jsonb not null default '{}'::jsonb,
  fotos            jsonb not null default '[]'::jsonb,
  firma_esp_nombre text not null default '',
  firma_esp_fecha  date,
  firma_cli_nombre text not null default '',
  firma_cli_fecha  date,
  firma_cli_img    text,
  cotizacion_id    text,
  creado_por       uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists ix_ordenes_equipo on public.ordenes (equipo_id);
create index if not exists ix_ordenes_cliente on public.ordenes (cliente_id);
create index if not exists ix_ordenes_especialista on public.ordenes (especialista_id);
create index if not exists ix_ordenes_estado on public.ordenes (estado);
create index if not exists ix_ordenes_programada on public.ordenes (fecha_programada);

-- Costos: solo el administrador los ve (el ingeniero NO puede leerlos)
create table if not exists public.ordenes_admin (
  orden_id          text primary key references public.ordenes(id) on update cascade on delete cascade,
  costo_servicio    numeric(12,2),
  costo_refacciones numeric(12,2),
  notas             text not null default '',
  updated_at        timestamptz not null default now()
);

-- 7. Cotizaciones (solo admin) ----------------------------------------------
create table if not exists public.cotizaciones (
  id            text primary key default ('COT-' || lpad(nextval('public.seq_cotizaciones')::text, 4, '0')),
  cliente_id    text not null references public.clientes(id) on update cascade on delete restrict,
  equipo_id     text references public.equipos(id) on update cascade on delete set null,
  fecha         date not null default current_date,
  vigencia_dias integer not null default 15,
  estado        text not null default 'Borrador' check (estado in ('Borrador','Enviada','Aceptada','Rechazada')),
  descuento_pct numeric(5,2) not null default 0,
  iva_pct       numeric(5,2) not null default 16,
  items         jsonb not null default '[]'::jsonb,
  notas         text not null default '',
  subtotal      numeric(12,2) not null default 0,
  total         numeric(12,2) not null default 0,
  orden_id      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 8. Eventos, notificaciones -------------------------------------------------
create table if not exists public.eventos (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null,
  fecha       date not null,
  hora        time not null default '09:00',
  para        uuid references public.profiles(id) on delete cascade,   -- null = todos
  tipo        text not null default 'Visita',
  cliente_id  text references public.clientes(id) on delete set null,
  equipo_id   text references public.equipos(id) on delete set null,
  orden_id    text,
  notas       text not null default '',
  creado_por  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ix_eventos_fecha on public.eventos (fecha);

create table if not exists public.notificaciones (
  id          uuid primary key default gen_random_uuid(),
  para        uuid references public.profiles(id) on delete cascade,   -- null = todos
  titulo      text not null,
  detalle     text not null default '',
  tipo        text not null default 'info',
  ref         text,                                                    -- ruta a abrir en la app
  creado_por  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists ix_notif_para on public.notificaciones (para, created_at desc);

create table if not exists public.lecturas (
  notificacion_id uuid not null references public.notificaciones(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at      timestamptz not null default now(),
  primary key (notificacion_id, user_id)
);

-- 9. Configuración de la empresa (una sola fila) --------------------------------
create table if not exists public.config (
  id               integer primary key default 1 check (id = 1),
  nombre_comercial text not null default 'ENVEX BIOMÉDICA',
  nombre_fiscal    text not null default '',
  rfc              text not null default '',
  direccion        text not null default '',
  ciudad           text not null default 'Mexicali, B.C.',
  telefono         text not null default '',
  correo           text not null default '',
  ultimo_respaldo  timestamptz,
  updated_at       timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict (id) do nothing;

-- 10. Bitácora de cambios (solo admin la puede leer) ----------------------------
create table if not exists public.audit_log (
  id           bigint generated always as identity primary key,
  tabla        text not null,
  registro_id  text,
  accion       text not null,
  usuario_id   uuid,
  antes        jsonb,
  despues      jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists ix_audit_fecha on public.audit_log (created_at desc);
create index if not exists ix_audit_registro on public.audit_log (tabla, registro_id);

create or replace function public.fn_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_antes jsonb;
  v_despues jsonb;
begin
  if TG_OP in ('UPDATE','DELETE') then
    v_antes := to_jsonb(OLD) - 'firma_cli_img';
  end if;
  if TG_OP in ('INSERT','UPDATE') then
    v_despues := to_jsonb(NEW) - 'firma_cli_img';
  end if;
  insert into public.audit_log (tabla, registro_id, accion, usuario_id, antes, despues)
  values (TG_TABLE_NAME, coalesce(v_despues ->> 'id', v_antes ->> 'id'), TG_OP, auth.uid(), v_antes, v_despues);
  return null;
end $$;

-- 11. Triggers de updated_at y bitácora --------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['clientes','proveedores','equipos','ordenes','cotizaciones','eventos'] loop
    execute format('drop trigger if exists trg_%I_touch on public.%I', t, t);
    execute format('create trigger trg_%I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
  foreach t in array array['clientes','proveedores','equipos','ordenes','cotizaciones','profiles'] loop
    execute format('drop trigger if exists trg_%I_audit on public.%I', t, t);
    execute format('create trigger trg_%I_audit after insert or update or delete on public.%I for each row execute function public.fn_audit()', t, t);
  end loop;
end $$;

-- 12. Reglas de negocio de las órdenes ---------------------------------------------
create or replace function public.fn_ordenes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_admin boolean := (auth.uid() is null) or public.is_admin();
  v_estado_cliente text;
begin
  if not v_admin then
    if TG_OP = 'INSERT' then
      -- el ingeniero que crea una orden se la asigna a sí mismo, prioridad Media
      new.especialista_id := auth.uid();
      new.prioridad       := 'Media';
      new.creado_por      := auth.uid();
      new.cotizacion_id   := null;
    else
      new.especialista_id := old.especialista_id;
      new.prioridad       := old.prioridad;
      new.creado_por      := old.creado_por;
      new.cotizacion_id   := old.cotizacion_id;
    end if;
  end if;

  if TG_OP = 'INSERT' and auth.uid() is not null then
    select estado into v_estado_cliente from public.clientes where id = new.cliente_id;
    if v_estado_cliente is distinct from 'Activo' then
      raise exception 'El cliente está inactivo: no se le pueden crear órdenes nuevas';
    end if;
  end if;

  if new.estado = 'Cerrada' then
    if new.fecha_cierre is null then
      raise exception 'Para cerrar la orden se necesita la fecha de cierre';
    end if;
    if btrim(coalesce(new.trabajo, '')) = '' then
      raise exception 'Para cerrar la orden se necesita describir el trabajo realizado';
    end if;
  end if;

  if new.estado = 'Cancelada' and btrim(coalesce(new.motivo_cancel, '')) = '' then
    raise exception 'Para cancelar la orden se necesita el motivo';
  end if;

  return new;
end $$;

drop trigger if exists trg_ordenes_guard on public.ordenes;
create trigger trg_ordenes_guard before insert or update on public.ordenes
  for each row execute function public.fn_ordenes_guard();

create or replace function public.fn_ordenes_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_frec   integer;
  v_ultima date;
begin
  -- Avisar al ingeniero asignado
  if new.especialista_id is not null
     and new.especialista_id is distinct from auth.uid()
     and (TG_OP = 'INSERT' or old.especialista_id is distinct from new.especialista_id) then
    insert into public.notificaciones (para, titulo, detalle, tipo, ref, creado_por)
    values (new.especialista_id,
            'Nueva orden asignada: ' || new.id,
            'Te asignaron la orden ' || new.id || ' (' || new.tipo_servicio || ')',
            'orden', '/ordenes/' || new.id, auth.uid());
  end if;

  -- Al cerrar: actualizar el equipo y avisar a los administradores
  if new.estado = 'Cerrada' and (TG_OP = 'INSERT' or old.estado is distinct from 'Cerrada') then
    select frec_mp into v_frec from public.equipos where id = new.equipo_id;
    select max(fecha_cierre) into v_ultima
      from public.ordenes
     where equipo_id = new.equipo_id and estado = 'Cerrada' and id <> new.id;

    update public.equipos e set
      estado = case
                 when v_ultima is null or new.fecha_cierre >= v_ultima
                   then coalesce(nullif(new.estado_equipo, ''), e.estado)
                 else e.estado
               end,
      prox_mp = case
                  when new.tipo_servicio ilike '%preventivo%' and v_frec is not null
                    then greatest(coalesce(e.prox_mp, date '1900-01-01'), new.fecha_cierre + v_frec)
                  else e.prox_mp
                end,
      fecha_calib = case
                      when new.tipo_servicio ilike '%calibraci%'
                        then greatest(coalesce(e.fecha_calib, date '1900-01-01'), new.fecha_cierre)
                      else e.fecha_calib
                    end,
      prox_calib = case
                     when new.tipo_servicio ilike '%calibraci%'
                       then greatest(coalesce(e.prox_calib, date '1900-01-01'), new.fecha_cierre + 365)
                     else e.prox_calib
                   end
    where e.id = new.equipo_id;

    insert into public.notificaciones (para, titulo, detalle, tipo, ref, creado_por)
    select p.id,
           'Orden cerrada: ' || new.id,
           'La orden ' || new.id || ' (' || new.tipo_servicio || ') fue cerrada.',
           'orden', '/ordenes/' || new.id, auth.uid()
      from public.profiles p
     where p.rol = 'admin' and p.activo and p.id is distinct from auth.uid();
  end if;

  return null;
end $$;

drop trigger if exists trg_ordenes_after on public.ordenes;
create trigger trg_ordenes_after after insert or update on public.ordenes
  for each row execute function public.fn_ordenes_after();

create or replace function public.fn_eventos_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.para is distinct from auth.uid() then
    insert into public.notificaciones (para, titulo, detalle, tipo, ref, creado_por)
    values (new.para,
            'Nuevo evento: ' || new.titulo,
            to_char(new.fecha, 'DD/MM/YYYY') || ' ' || to_char(new.hora, 'HH24:MI') || ' · ' || new.tipo,
            'evento', '/calendario', auth.uid());
  end if;
  return null;
end $$;

drop trigger if exists trg_eventos_after on public.eventos;
create trigger trg_eventos_after after insert on public.eventos
  for each row execute function public.fn_eventos_after();

-- 13. Ajustar las secuencias después de importar datos (solo admin) ------------------
create or replace function public.sync_sequences() returns void
language plpgsql security definer set search_path = public as $$
declare m bigint;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Solo el administrador puede hacer esto';
  end if;
  select coalesce(max(substring(id from '(\d{1,12})$')::bigint), 0) into m from public.clientes;
  perform setval('public.seq_clientes', greatest(m, 1), m > 0);
  select coalesce(max(substring(id from '(\d{1,12})$')::bigint), 0) into m from public.equipos;
  perform setval('public.seq_equipos', greatest(m, 1), m > 0);
  select coalesce(max(substring(id from '(\d{1,12})$')::bigint), 0) into m from public.ordenes;
  perform setval('public.seq_ordenes', greatest(m, 1), m > 0);
  select coalesce(max(substring(id from '(\d{1,12})$')::bigint), 0) into m from public.cotizaciones;
  perform setval('public.seq_cotizaciones', greatest(m, 1), m > 0);
  select coalesce(max(substring(id from '(\d{1,12})$')::bigint), 0) into m from public.proveedores;
  perform setval('public.seq_proveedores', greatest(m, 1), m > 0);
end $$;

-- 14. SEGURIDAD: RLS por rol -------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.clientes       enable row level security;
alter table public.proveedores    enable row level security;
alter table public.equipos        enable row level security;
alter table public.ordenes        enable row level security;
alter table public.ordenes_admin  enable row level security;
alter table public.cotizaciones   enable row level security;
alter table public.eventos        enable row level security;
alter table public.notificaciones enable row level security;
alter table public.lecturas       enable row level security;
alter table public.config         enable row level security;
alter table public.audit_log      enable row level security;

-- Perfiles: todos los activos ven la lista (para asignar órdenes); cada quien ve el suyo
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (public.is_staff() or id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Clientes, equipos y proveedores: todos leen, solo admin escribe
do $$
declare t text;
begin
  foreach t in array array['clientes','equipos','proveedores'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_staff())', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_ins', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_ins', t);
    execute format('drop policy if exists %I on public.%I', t || '_upd', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_upd', t);
    execute format('drop policy if exists %I on public.%I', t || '_del', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_del', t);
  end loop;
end $$;

-- Órdenes: todos leen; cualquiera crea; edita el admin o el ingeniero asignado; borra el admin
drop policy if exists ordenes_select on public.ordenes;
create policy ordenes_select on public.ordenes for select to authenticated using (public.is_staff());
drop policy if exists ordenes_ins on public.ordenes;
create policy ordenes_ins on public.ordenes for insert to authenticated with check (public.is_staff());
drop policy if exists ordenes_upd on public.ordenes;
create policy ordenes_upd on public.ordenes for update to authenticated
  using (public.is_admin() or especialista_id = auth.uid())
  with check (public.is_admin() or especialista_id = auth.uid());
drop policy if exists ordenes_del on public.ordenes;
create policy ordenes_del on public.ordenes for delete to authenticated using (public.is_admin());

-- Solo admin: costos, cotizaciones, bitácora
do $$
declare t text;
begin
  foreach t in array array['ordenes_admin','cotizaciones'] loop
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_all', t);
  end loop;
end $$;
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated using (public.is_admin());

-- Eventos: cada quien ve los suyos y los de "todos"; el admin ve todos y los administra
drop policy if exists eventos_select on public.eventos;
create policy eventos_select on public.eventos for select to authenticated
  using (public.is_staff() and (para is null or para = auth.uid() or public.is_admin()));
drop policy if exists eventos_ins on public.eventos;
create policy eventos_ins on public.eventos for insert to authenticated with check (public.is_admin());
drop policy if exists eventos_upd on public.eventos;
create policy eventos_upd on public.eventos for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists eventos_del on public.eventos;
create policy eventos_del on public.eventos for delete to authenticated using (public.is_admin());

-- Notificaciones: las tuyas y las de "todos"
drop policy if exists notif_select on public.notificaciones;
create policy notif_select on public.notificaciones for select to authenticated
  using (public.is_staff() and (para is null or para = auth.uid()));
drop policy if exists notif_ins on public.notificaciones;
create policy notif_ins on public.notificaciones for insert to authenticated with check (public.is_admin());
drop policy if exists notif_del on public.notificaciones;
create policy notif_del on public.notificaciones for delete to authenticated using (public.is_admin());

-- Lecturas (marcar como leída): solo las propias
drop policy if exists lecturas_select on public.lecturas;
create policy lecturas_select on public.lecturas for select to authenticated using (user_id = auth.uid());
drop policy if exists lecturas_ins on public.lecturas;
create policy lecturas_ins on public.lecturas for insert to authenticated with check (user_id = auth.uid());

-- Configuración: todos leen, solo admin cambia
drop policy if exists config_select on public.config;
create policy config_select on public.config for select to authenticated using (public.is_staff());
drop policy if exists config_upd on public.config;
create policy config_upd on public.config for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 15. Permisos de las tablas: sin sesión NO hay acceso a nada -------------------------------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.sync_sequences() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;

-- 16. Fotos de evidencia (Storage privado) ----------------------------------------------------
insert into storage.buckets (id, name, public)
values ('evidencias', 'evidencias', false)
on conflict (id) do nothing;

drop policy if exists evidencias_select on storage.objects;
create policy evidencias_select on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and public.is_staff());
drop policy if exists evidencias_insert on storage.objects;
create policy evidencias_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and public.is_staff());
drop policy if exists evidencias_delete on storage.objects;
create policy evidencias_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidencias' and public.is_admin());

-- 17. Tiempo real (la app se actualiza sola cuando alguien guarda) ----------------------------
do $$
declare t text;
begin
  foreach t in array array['clientes','equipos','ordenes','proveedores','cotizaciones','eventos','notificaciones','profiles'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then
      null; -- ya estaba agregada
    end;
  end loop;
end $$;

-- ¡Listo! Siguiente paso: Authentication > Users > Add user (tu correo y contraseña).
-- Ese primer usuario queda como administrador automáticamente.
