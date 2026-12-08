-- =====================================================================
--  WeekMenuIA — Aviso de las 16:00 (paso 9)
--
--  Todos los días a las 4:00 p. m. (hora de Perú) cada celular que activó
--  el aviso recibe una notificación con el menú de mañana y el recordatorio
--  de tener los ingredientes listos.
--
--  Cómo usarlo:
--    ANTES crea la función «aviso-manana» (ver supabase/AVISO-16H-PASOS.md).
--    Luego: Supabase → "SQL Editor" → "New query" → pega TODO → "Run".
--  Se puede volver a ejecutar sin romper nada.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1. Celulares que activaron el aviso ----------------------------------
create table if not exists public.avisos_celular (
  endpoint   text primary key,                       -- dirección del celular (la da el navegador)
  user_id    uuid not null references auth.users(id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  creado_en  timestamptz not null default now()
);
create index if not exists avisos_celular_user on public.avisos_celular(user_id);
alter table public.avisos_celular enable row level security;
-- Sin reglas: nadie lo lee directo; solo con las funciones de abajo.

-- Activar el aviso en este celular
create or replace function public.guardar_aviso(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Primero entra a tu cuenta'; end if;
  if coalesce(p_endpoint, '') !~ '^https://' then raise exception 'Dirección no válida'; end if;
  insert into public.avisos_celular (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, creado_en = now();
end $$;

-- Apagar el aviso en este celular
create or replace function public.quitar_aviso(p_endpoint text)
returns void
language sql security definer set search_path = public
as $$
  delete from public.avisos_celular where endpoint = p_endpoint and user_id = auth.uid()
$$;

revoke all on function public.guardar_aviso(text, text, text) from public, anon;
revoke all on function public.quitar_aviso(text) from public, anon;
grant execute on function public.guardar_aviso(text, text, text) to authenticated;
grant execute on function public.quitar_aviso(text) to authenticated;


-- 2. Lo que usa la función «aviso-manana» (solo el servidor) -----------
-- Celulares con el aviso activo + el menú de mañana de su hogar.
-- p_user: si viene, solo los de esa persona (botón «Probar aviso»).
create or replace function public.avisos_de_manana(p_user uuid default null)
returns table (endpoint text, p256dh text, auth text, fecha date,
               desayuno text, media_manana text, almuerzo text, cena text)
language sql stable security definer set search_path = public
as $$
  with hoy as (select (now() at time zone 'America/Lima')::date as d)
  select a.endpoint, a.p256dh, a.auth, (hoy.d + 1),
         coalesce(md.desayuno, ''), coalesce(md.media_manana, ''),
         coalesce(md.almuerzo, ''), coalesce(md.cena, '')
  from public.avisos_celular a
  cross join hoy
  join public.miembros m on m.user_id = a.user_id
  join public.hogares h  on h.id = m.hogar_id and h.activo_hasta >= hoy.d
  left join public.cuentas c on c.user_id = a.user_id
  left join public.menu_dias md on md.hogar_id = h.id and md.fecha = hoy.d + 1
  where (p_user is null or a.user_id = p_user)
    and (coalesce(c.estado, 'activa') = 'activa'
         or exists (select 1 from public.admins ad where ad.user_id = a.user_id))
$$;

-- Clave secreta para que solo el reloj de las 16:00 pueda mandar el aviso a todos.
-- Se crea sola (nadie la ve) y se guarda en la bóveda de Supabase.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'aviso_clave') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'aviso_clave',
                                'Clave del aviso de las 16:00');
  end if;
end $$;

create or replace function public.aviso_clave_ok(p_clave text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(p_clave, '') <> ''
     and exists (select 1 from vault.decrypted_secrets where name = 'aviso_clave' and decrypted_secret = p_clave)
$$;

revoke all on function public.avisos_de_manana(uuid) from public, anon, authenticated;
revoke all on function public.aviso_clave_ok(text) from public, anon, authenticated;
grant execute on function public.avisos_de_manana(uuid) to service_role;
grant execute on function public.aviso_clave_ok(text) to service_role;


-- 3. El reloj: todos los días a las 16:00 de Perú (= 21:00 UTC) ---------
select cron.schedule(
  'aviso-manana-16h',
  '0 21 * * *',
  $cron$
    select net.http_post(
      url     := 'https://qnskxjdxaczepupdrajz.supabase.co/functions/v1/aviso-manana',
      headers := jsonb_build_object(
                   'Content-Type', 'application/json',
                   'x-aviso-clave', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_clave')),
      body    := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);

-- Listo. Para ver si corrió:  select * from cron.job_run_details order by start_time desc limit 5;
