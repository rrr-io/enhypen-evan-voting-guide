/* Le foto di un post di X, alla risoluzione originale.

   Dove si prende l'elenco delle foto: fino a metà dicembre 2026 lo dava
   l'endpoint del widget di embed di X, cdn.syndication.twimg.com. Poi ha
   cominciato a rispondere {"error":"Forbidden."} a tutti, da qualunque IP e
   con qualunque parametro. Ora l'elenco viene da due servizi pubblici che
   esistono proprio per fare le anteprime dei post di X su Discord e Telegram:

     1. FxTwitter  — api.fxtwitter.com
     2. VxTwitter  — api.vxtwitter.com

   Si prova il primo, se non va il secondo. Prima direttamente dal telefono, e
   se il browser lo blocca (CORS) passando dal nostro dominio, come già fanno
   YouTube e le immagini. Sono terze parti: vedono l'id del post e nient'altro,
   e un giorno potrebbero smettere anche loro. Per questo sono due.

   Le immagini vere invece arrivano sempre da pbs.twimg.com, il server di X,
   tramite il proxy /x-media: risoluzione originale come prima. */

export const PROXY_MEDIA = "/x-media";

/* Da un link di X all'id del post. Regge x.com e twitter.com, il parametro di
   tracciamento in coda e il suffisso /photo/2. */
export function postId(input) {
  const s = String(input || "").trim();
  if (!s) return null;
  if (/^\d{5,25}$/.test(s)) return s;
  let u;
  try {
    u = new URL(s.startsWith("http") ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|mobile|m)\./, "");
  if (!/^(x\.com|twitter\.com|vxtwitter\.com|fxtwitter\.com)$/.test(host)) return null;
  const m = u.pathname.match(/\/status(?:es)?\/(\d{5,25})/);
  return m ? m[1] : null;
}

/* L'endpoint di sindacazione vuole un gettone ricavato dall'id. È lo stesso
   calcolo che fa il widget ufficiale di X. */
/* pbs.twimg.com → il nostro dominio, e sempre alla misura originale:
   senza name=orig X serve una versione ridotta. */
export function mediaUrl(raw, { orig = true } = {}) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  const ext = (u.pathname.match(/\.(\w+)$/) || [, u.searchParams.get("format") || "jpg"])[1];
  const path = u.pathname.replace(/\.\w+$/, "");
  const q = orig ? `?format=${ext}&name=orig` : `?format=${ext}&name=small`;
  return `${PROXY_MEDIA}${path}${q}`;
}

/* Una foto di un post è un indirizzo pbs.twimg.com/media/…; le copertine dei
   video stanno sotto altri percorsi e restano fuori. */
const PHOTO = /^https?:\/\/pbs\.twimg\.com\/media\/[\w-]+/;

/* Invece di dipendere dalla forma esatta della risposta di ciascun servizio,
   si cercano gli indirizzi delle foto ovunque stiano nel JSON. Così regge
   tutti e due i servizi, e anche un loro cambio di struttura. Le misure si
   prendono dall'oggetto che contiene l'indirizzo, quando ci sono. */
function photosFrom(data) {
  const found = new Map(); // chiave della foto → { url, width, height }
  const dims = (o) => ({
    width: o.width || o.size?.width || o.original_info?.width || 0,
    height: o.height || o.size?.height || o.original_info?.height || 0,
  });
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    for (const v of Object.values(node)) {
      if (typeof v === "string" && PHOTO.test(v)) {
        const key = v.match(PHOTO)[0].replace(/\.\w+$/, "");
        const d = dims(node);
        const prev = found.get(key);
        if (!prev) found.set(key, { url: v, ...d });
        else if (!prev.width && d.width) found.set(key, { ...prev, ...d });
      } else if (v && typeof v === "object") {
        visit(v);
      }
    }
  };
  visit(data);
  return [...found.values()];
}

/* Le due fonti, ognuna provata prima direttamente e poi dal nostro dominio. */
const SOURCES = [
  { name: "FxTwitter", direct: (id) => `https://api.fxtwitter.com/status/${id}`, proxy: (id) => `/x-fx/status/${id}` },
  { name: "VxTwitter", direct: (id) => `https://api.vxtwitter.com/Twitter/status/${id}`, proxy: (id) => `/x-vx/Twitter/status/${id}` },
];

async function tryJson(url) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    return { fail: "non raggiungibile" }; // di solito CORS, o proxy mancante
  }
  const body = await res.text();
  try {
    return { status: res.status, data: JSON.parse(body) };
  } catch {
    return { fail: `${res.status}, risposta non JSON` };
  }
}

function pick(data, paths) {
  for (const path of paths) {
    const v = path.split(".").reduce((o, k) => (o == null ? o : o[k]), data);
    if (typeof v === "string" && v) return v;
  }
  return "";
}

/* Torna { author, handle, text, photos } oppure lancia con un motivo leggibile. */
export async function loadPost(id) {
  const tried = [];
  let notFound = false;

  for (const src of SOURCES) {
    for (const [how, url] of [["diretto", src.direct(id)], ["via sito", src.proxy(id)]]) {
      const r = await tryJson(url);
      if (r.fail) {
        tried.push(`${src.name} ${how}: ${r.fail}`);
        continue;
      }
      const photos = photosFrom(r.data);
      if (r.status === 404 || r.data?.code === 404) {
        notFound = true;
        tried.push(`${src.name} ${how}: post non trovato`);
        break; // inutile riprovare la stessa fonte dall'altra strada
      }
      if (r.status >= 400) {
        tried.push(`${src.name} ${how}: ${r.status}`);
        continue;
      }
      return {
        id,
        source: src.name,
        author: pick(r.data, ["tweet.author.name", "user_name", "author.name"]),
        handle: pick(r.data, ["tweet.author.screen_name", "user_screen_name", "author.screen_name"]),
        text: pick(r.data, ["tweet.text", "text"]).replace(/https:\/\/t\.co\/\w+\s*$/, "").trim(),
        photos,
      };
    }
  }

  if (notFound) {
    throw new Error("post non trovato: cancellato, protetto, o di un account privato");
  }
  throw new Error(`nessuna fonte ha risposto (${tried.join(" · ")})`);
}

/* Scarica una foto e la impacchetta come File, pronta per il salvataggio.

   L'estensione si ricava dall'URL, non dal content-type della risposta: se il
   proxy è configurato male e risponde application/octet-stream, il file
   finirebbe chiamato .octet-stream e la Galleria dell'iPhone lo rifiuterebbe. */
export async function fetchPhoto(photo, name) {
  const res = await fetch(mediaUrl(photo.url));
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "il proxy /x-media non sta inoltrando (404 dal sito, non da X): manca il blocco nel Caddyfile"
        : `immagine non scaricata (${res.status})`
    );
  }
  const blob = await res.blob();
  if (blob.type.startsWith("text/") || blob.size < 1024) {
    throw new Error("il proxy /x-media ha risposto una pagina al posto dell'immagine");
  }

  const ext = (photo.url.match(/\.(\w+)(?:$|\?)/) || [, "jpg"])[1].toLowerCase();
  const safe = ext === "jpeg" ? "jpg" : ext;
  const type = blob.type.startsWith("image/")
    ? blob.type
    : `image/${safe === "jpg" ? "jpeg" : safe}`;
  return new File([blob], `${name}.${safe}`, { type });
}
