# Aviso de las 16:00: cómo activarlo en Supabase

Se hace una sola vez. Son 4 pasos, en este orden.

Abre https://supabase.com/dashboard y entra al proyecto **weekmenuia**.

## Paso 1: Crear la función «aviso-manana»

1. En el menú izquierdo toca **Edge Functions**.
2. Toca **Deploy a new function** y elige **Via Editor**.
3. Donde dice el nombre de la función escribe: `aviso-manana` (así, sin tilde y con guion).
4. Borra todo el código de ejemplo y pega TODO el contenido del archivo
   `supabase/functions/aviso-manana/index.ts`.
5. Toca **Deploy function** y espera a que diga que terminó.

## Paso 2: Apagar la verificación JWT

1. Dentro de la función `aviso-manana`, entra a **Details** (o **Settings**).
2. Busca **Enforce JWT verification** (o **Verify JWT**) y **apágalo**.
3. Toca **Save**.

(La función ya revisa por su cuenta quién la llama, con una clave secreta o con la sesión de la persona.)

## Paso 3: Guardar la llave secreta

1. En **Edge Functions**, toca **Secrets**.
2. Agrega un secreto nuevo:
   - **Name:** `VAPID_KEYS`
   - **Value:** la línea larga que empieza con `{"publicKey"` del archivo
     `supabase/SECRETO-aviso-no-subir.txt` (está solo en tu computadora; no la compartas).
3. Toca **Save**.

## Paso 4: Correr el SQL

1. En el menú izquierdo toca **SQL Editor**, luego **New query**.
2. Pega TODO el archivo `supabase/09-aviso-16h.sql` y toca **Run**.
3. Debe decir **Success**.

## Probar

1. En el celular abre WeekMenuIA desde el ícono.
2. En la tarjeta **Mañana** toca **Activar aviso** y luego **Permitir**.
3. Toca **Probar ahora**: en unos segundos llega la notificación con el menú de mañana.

Desde ese día llega sola todos los días a las 4:00 p. m. Cada persona del hogar la activa en su propio celular.

### Si algo falla

- Para ver si el reloj de las 16:00 corrió, en el SQL Editor:
  `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;`
- Para ver cuántos celulares tienen el aviso: `select count(*) from public.avisos_celular;`
- Los errores de la función se ven en **Edge Functions → aviso-manana → Logs**.
