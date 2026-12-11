/* Le foto di un post di X, alla risoluzione originale.

   Due cose servono dal dominio di X, e nessuna delle due si può prendere
   direttamente dal browser:

     1. l'elenco delle foto del post. Lo dà l'endpoint che usa il widget di
        embed di X, cdn.syndication.twimg.com/tweet-result, che non manda
        l'intestazione Access-Control-Allow-Origin.
     2. i byte delle immagini da pbs.twimg.com. Per metterle nel foglio di
        condivisione bisogna leggerle con fetch, e anche lì serve quella
        intestazione.

   Quindi tutt'e due passano dal nostro dominio, come già fa la miniatura di
   YouTube: due righe nel Caddyfile, stanno in MAKE-ASSETS.md. Senza quelle, la
   scheda lo dice e non finge di funzionare. */

export const PROXY_POST = "/x-post";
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
function token(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

/* pbs.twimg.com → il nostro dominio, e sempre alla misura originale:
   senza name=orig X serve una versione ridotta. */
export function mediaUrl(raw, { orig = true } = {}) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return raw;
  }
  const ext = (u.pathname.match(/\.(\w+)$/) || [, "jpg"])[1];
  const path = u.pathname.replace(/\.\w+$/, "");
  const q = orig ? `?format=${ext}&name=orig` : `?format=${ext}&name=small`;
  return `${PROXY_MEDIA}${path}${q}`;
}

function photosFrom(data) {
  const out = [];
  const seen = new Set();
  const push = (url, width, height) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ url, width: width || 0, height: height || 0 });
  };

  /* mediaDetails ha anche le foto dei post con più media e le copertine dei
     video; photos ha solo le immagini vere. Si prendono tutte e due e si
     tolgono i doppioni. */
  for (const m of data?.mediaDetails || []) {
    if (m.type === "photo") push(m.media_url_https, m.original_info?.width, m.original_info?.height);
  }
  for (const p of data?.photos || []) push(p.url, p.width, p.height);
  return out;
}

/* Torna { author, handle, text, photos } oppure lancia con un motivo leggibile. */
export async function loadPost(id) {
  const url = `${PROXY_POST}/tweet-result?id=${id}&token=${token(id)}&lang=it`;
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("non riesco a contattare il server: manca il blocco /x-post nel Caddyfile?");
  }
  /* Il corpo si legge sempre prima di decidere, anche sui 404.
     Senza il blocco /x-post nel Caddyfile, la richiesta finisce al file_server
     che risponde 404 con una pagina HTML: identica, da fuori, a un 404 di X
     per un post cancellato. Distinguere i due casi è tutto, perché la cosa da
     fare è opposta. */
  const body = await res.text();
  let data = null;
  try {
    data = JSON.parse(body);
  } catch {
    /* non è JSON: non ha risposto X */
  }

  if (data === null) {
    throw new Error(
      res.status === 404
        ? "il proxy /x-post non sta inoltrando (404 dal sito, non da X): manca il blocco nel Caddyfile"
        : `il proxy /x-post ha risposto ${res.status} con qualcosa che non è JSON`
    );
  }

  if (res.status === 404 || data.__typename === "TweetTombstone" || data.tombstone) {
    throw new Error("post non trovato su X: cancellato, protetto, o di un account privato");
  }
  if (!res.ok) throw new Error(`X ha risposto ${res.status}`);

  const photos = photosFrom(data);
  return {
    id,
    author: data?.user?.name || "",
    handle: data?.user?.screen_name || "",
    text: (data?.text || "").replace(/https:\/\/t\.co\/\w+\s*$/, "").trim(),
    photos,
  };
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
