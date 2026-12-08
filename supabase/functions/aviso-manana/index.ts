// =====================================================================
//  WeekMenuIA — función «aviso-manana» (Supabase Edge Function)
//  Manda la notificación con el menú de mañana a los celulares.
//   • Con la clave secreta (el reloj de las 16:00): a todos.
//   • Con la sesión de una persona (botón «Probar aviso»): solo a ella.
//  Necesita el secreto VAPID_KEYS (ver supabase/AVISO-16H-PASOS.md).
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso-clave",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

let servidor: webpush.ApplicationServer | null = null;
async function appServer() {
  if (!servidor) {
    const llaves = await webpush.importVapidKeys(JSON.parse(Deno.env.get("VAPID_KEYS")!), { extractable: false });
    servidor = await webpush.ApplicationServer.new({
      contactInformation: "https://saacostah2005-collab.github.io/menu-semanal/",
      vapidKeys: llaves,
    });
  }
  return servidor;
}

type Fila = {
  endpoint: string; p256dh: string; auth: string; fecha: string;
  desayuno: string; media_manana: string; almuerzo: string; cena: string;
};

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const vacio = (v: string) => !v || /^(libre|sin definir)$/i.test(v.trim());
const texto = (v: string) => v.replace(/\s*\+\s*/g, " + ").replace(/\s*\/\s*/g, " / ");
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function consejos(f: Fila) {
  const congelar: [RegExp, string][] = [
    [/pollo|gallina|pavo/, "el pollo"],
    [/carne|res\b|lomo|bistec|asado|estofado|seco de|guiso/, "la carne"],
    [/cerdo|chancho|chicharron/, "el cerdo"],
    [/pescado|bonito|trucha|jurel|caballa|tilapia|merluza|ceviche|sudado/, "el pescado"],
  ];
  const sacar = new Set<string>();
  let remojar = false;
  for (const v of [f.almuerzo, f.cena]) {
    if (vacio(v)) continue;
    const n = norm(v);
    for (const [re, cual] of congelar) if (re.test(n)) { sacar.add(cual); break; }
    if (/frejol|frijol|garbanzo|pallar|haba|lenteja/.test(n)) remojar = true;
  }
  const tips: string[] = [];
  sacar.forEach((c) => tips.push(`🧊 Saca ${c} del congelador esta noche.`));
  if (remojar) tips.push("🫘 Deja remojando las menestras esta noche.");
  return tips;
}

function mensaje(f: Fila) {
  const d = new Date(f.fecha + "T12:00:00Z");
  const dia = DIAS[d.getUTCDay()] + " " + d.getUTCDate();
  const comidas: [string, string][] = [
    ["Desayuno", f.desayuno], ["Media mañana", f.media_manana], ["Almuerzo", f.almuerzo], ["Cena", f.cena],
  ];
  const lineas = comidas.filter(([, v]) => !vacio(v)).map(([n, v]) => `${n}: ${texto(v)}`);
  if (!lineas.length) {
    return {
      title: `📝 Mañana ${dia} todavía no tiene menú`,
      body: "Entra a WeekMenuIA y arma el menú de mañana para tener todo listo.",
      url: "./",
    };
  }
  return {
    title: `🍽️ Menú de mañana · ${dia}`,
    body: [...lineas, ...consejos(f), "✅ Revisa que tengas todos los ingredientes listos."].join("\n"),
    url: "./",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // ¿Quién llama?
  let soloUsuario: string | null = null;
  const clave = req.headers.get("x-aviso-clave");
  if (clave) {
    const { data: ok } = await db.rpc("aviso_clave_ok", { p_clave: clave });
    if (!ok) return responder({ error: "Clave incorrecta" }, 401);
  } else {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data, error } = token ? await db.auth.getUser(token) : { data: null, error: true };
    if (error || !data?.user) return responder({ error: "Primero entra a tu cuenta" }, 401);
    soloUsuario = data.user.id;
  }

  const { data: filas, error } = await db.rpc("avisos_de_manana", { p_user: soloUsuario });
  if (error) return responder({ error: error.message }, 500);

  const app = await appServer();
  let enviados = 0, fallidos = 0;
  const vencidos: string[] = [];
  await Promise.all((filas as Fila[]).map(async (f) => {
    try {
      const sub = app.subscribe({ endpoint: f.endpoint, keys: { p256dh: f.p256dh, auth: f.auth } });
      await sub.pushTextMessage(JSON.stringify(mensaje(f)), { ttl: 6 * 3600, urgency: webpush.Urgency.High, topic: "manana" });
      enviados++;
    } catch (e) {
      fallidos++;
      if (e instanceof webpush.PushMessageError && e.isGone()) vencidos.push(f.endpoint);
      else console.error("No se pudo enviar:", String(e));
    }
  }));
  if (vencidos.length) await db.from("avisos_celular").delete().in("endpoint", vencidos);

  return responder({ celulares: (filas as Fila[]).length, enviados, fallidos, vencidos: vencidos.length });
});
