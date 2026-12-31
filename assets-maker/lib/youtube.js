/* Miniatura di un video YouTube, portata dentro una storia.

   Il punto delicato: i server delle miniature (i.ytimg.com) non mandano
   l'intestazione Access-Control-Allow-Origin. Una foto caricata da un altro
   dominio senza quell'intestazione "contamina" il canvas, e da un canvas
   contaminato il browser vieta toBlob: l'immagine si vedrebbe nell'anteprima
   ma non si potrebbe scaricare.

   Quindi si prova in quest'ordine:
     1. stesso dominio, via /yt-thumb/… — serve una riga nel Caddyfile,
        vedi MAKE-ASSETS.md. È la strada buona.
     2. direttamente da ytimg con crossOrigin: se un giorno aggiungessero
        l'intestazione funzionerebbe da sé. Oggi di norma fallisce.
     3. niente da fare: l'interfaccia chiede di trascinare la miniatura a mano
        (si salva dal video con un tocco lungo). */

export const THUMB_PROXY = "/yt-thumb";

/* Da qualunque forma di link all'id del video. */
export function videoId(input) {
  const s = String(input || "").trim();
  if (!s) return null;
  if (/^[\w-]{11}$/.test(s)) return s;
  let u;
  try {
    u = new URL(s.startsWith("http") ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (host === "youtu.be") return clean(u.pathname.slice(1));
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return null;
  if (u.pathname === "/watch") return clean(u.searchParams.get("v"));
  const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/);
  if (m) return clean(m[2]);
  return null;
}

const clean = (v) => (v && /^[\w-]{11}$/.test(v) ? v : null);

/* Dalla più grande alla più piccola: maxres non esiste per tutti i video. */
const NAMES = ["maxresdefault", "sddefault", "hqdefault"];

function urlsFor(id) {
  const out = [];
  for (const n of NAMES) {
    out.push({ src: `${THUMB_PROXY}/${id}/${n}.jpg`, sameOrigin: true, name: n });
    out.push({ src: `https://i.ytimg.com/vi/${id}/${n}.jpg`, sameOrigin: false, name: n });
  }
  return out;
}

function tryLoad(src, sameOrigin) {
  return new Promise((resolve) => {
    const img = new Image();
    if (!sameOrigin) img.crossOrigin = "anonymous";
    img.onload = () => {
      /* YouTube risponde comunque 200 con un segnaposto grigio 120×90 quando
         quella misura non esiste: si riconosce dall'altezza. */
      if (img.naturalWidth < 200) return resolve(null);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/* Torna { image, name, origin } oppure null se nessuna strada ha funzionato. */
export async function loadThumb(id) {
  for (const { src, sameOrigin, name } of urlsFor(id)) {
    const image = await tryLoad(src, sameOrigin);
    if (image) return { image, name, origin: sameOrigin ? "proxy" : "diretto" };
  }
  return null;
}

/* Il canvas è utilizzabile davvero? Lo si scopre solo provandoci. */
export function canExport(canvas) {
  try {
    canvas.getContext("2d").getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

/* La miniatura così com'è, per salvarla senza la storia intorno. Si prendono
   i byte originali del JPEG di YouTube (niente ricodifica, niente perdita):
   la foto è già in cache, quindi la richiesta non costa nulla. Se l'hai
   messa tu a mano torna il tuo file identico. */
export async function thumbFile(thumb, id) {
  if (!thumb) throw new Error("manca la miniatura");
  if (thumb.file) return thumb.file;
  const res = await fetch(thumb.image.src);
  if (!res.ok) throw new Error(`la miniatura non si scarica (${res.status})`);
  const blob = await res.blob();
  const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  const ext = type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
  return new File([blob], `youtube-${id || "video"}-${thumb.name}.${ext}`, { type });
}
