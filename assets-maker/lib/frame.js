/* Il template dei post e delle storie, riusato dal sito.

   Cornice, fiorellini, logo e firma vengono da src/lib/cardImage.js: se un
   giorno cambia il template lì, cambia anche qui, non ci sono due copie.

   Qui si aggiunge quello che serve a questo modulo:
     - ridimensionare il template a una risoluzione più alta
     - calcolare dove va il media, con una modalità che adatta la cornice
       intorno a lui invece di rimpicciolirlo per farlo stare nei margini
     - disegnare sfondo e cornice separatamente, perché nel video lo sfondo
       si dipinge una volta sola e non per ognuno dei mille fotogrammi. */

import {
  THEME,
  FORMATS,
  background,
  loadImage,
  tracked,
  waitForFonts,
} from "../../src/lib/cardImage";

export { THEME, FORMATS, waitForFonts, loadImage };

export const assetUrl = (p) => `${import.meta.env.BASE_URL}${p}`;

/* Quante volte 1080 di larghezza. Instagram non usa più di 1440 px in
   larghezza per il feed, quindi oltre si occupa spazio per niente. */
export const SCALES = [
  { id: "1", k: 1, label: "1080 px" },
  { id: "1.33", k: 4 / 3, label: "1440 px" },
];

export const MODES = [
  { id: "adatta", label: "Cornice adattiva" },
  { id: "cornice", label: "Cornice fissa" },
  { id: "pieno", label: "A tutto schermo" },
];

/* Le misure del template sono in pixel su base 1080: per disegnare più grande
   si moltiplica tutto, così le proporzioni restano identiche. */
export function scaleFormat(f, k) {
  if (k === 1) return f;
  const out = { ...f };
  for (const key of Object.keys(f)) {
    if (typeof f[key] === "number" && key !== "rows" && key !== "flowers") {
      out[key] = f[key] * k;
    }
  }
  return out;
}

export function coverRect(img, box) {
  const s = Math.max(box.w / img.width, box.h / img.height);
  const w = img.width * s;
  const h = img.height * s;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, scale: s };
}

export function containRect(img, box) {
  const s = Math.min(box.w / img.width, box.h / img.height);
  const w = img.width * s;
  const h = img.height * s;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, scale: s };
}

function roundedPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (!r) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---- geometria ----

   Dove finisce il media, e se logo e firma gli stanno sopra o accanto.

   "adatta" è la modalità pensata per i video: il media prende tutta la
   larghezza utile, e la cornice si sistema in quel che resta. Se avanza
   abbastanza spazio sopra e sotto, logo e firma ci vanno dentro e il video
   resta pulito; se non avanza, il media arriva al bordo e logo e firma gli
   finiscono sopra con un velo. In nessuno dei due casi il video viene
   rimpicciolito per fare posto ai margini. */
export function layout(f, { mode = "cornice", aspect = 1, logoH = 0 } = {}) {
  const innerX = f.frame;
  const innerW = f.w - f.frame * 2;
  const innerY = f.frame;
  const innerH = f.h - f.frame * 2;

  if (mode === "pieno") {
    return { x: innerX, y: innerY, w: innerW, h: innerH, radius: 0, overlay: true };
  }

  if (mode === "adatta") {
    const w = innerW;
    const h = Math.min(w / aspect, innerH);
    const spare = innerH - h;
    const needTop = f.logoTop - f.frame + logoH + f.blockGap * 0.5;
    const needBottom = f.pad * 1.15;

    if (spare >= needTop + needBottom) {
      const extra = (spare - needTop - needBottom) / 2;
      return {
        x: innerX,
        y: innerY + needTop + extra,
        w,
        h,
        radius: f.pad * 0.12,
        overlay: false,
      };
    }
    return { x: innerX, y: innerY + spare / 2, w, h, radius: 0, overlay: true };
  }

  // "cornice": riquadro fisso dentro i margini, uguale su tutte le card
  const top = f.logoTop + logoH + f.blockGap * 0.7;
  const bottom = f.h - f.pad * 1.5;
  return {
    x: f.pad,
    y: top,
    w: f.w - f.pad * 2,
    h: bottom - top,
    radius: f.pad * 0.16,
    overlay: false,
  };
}

/* ---- disegno ---- */

export function paintBackground(ctx, f, seed = 0) {
  background(ctx, f, seed);
}

/* Velo chiaro dietro al logo e alla firma, per quando il media arriva fino al
   bordo e il rosso non si leggerebbe. */
function scrim(ctx, f, y, h, from) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  /* Tre fermate invece di due: il bianco resta pieno dove stanno logo e
     firma e sfuma dopo, altrimenti su un'immagine satura non si leggono. */
  const at = (t) => (from === "top" ? t : 1 - t);
  g.addColorStop(at(0), "rgba(255,255,255,.97)");
  g.addColorStop(at(0.55), "rgba(255,255,255,.80)");
  g.addColorStop(at(1), "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(f.frame, y, f.w - f.frame * 2, h);
}

/* Solo la firma. Il drawFooter del sito stampa sopra anche l'indirizzo del
   dominio, che su un post da condividere non serve: lì resta com'è, qui no. */
function signature(ctx, f) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = THEME.red;
  ctx.font = `700 ${f.eyebrow}px 'JetBrains Mono', monospace`;
  tracked(ctx, "ENHYPEN ITALIA", f.w / 2, f.h - f.pad * 0.7, f.eyebrow * 0.5);
}

export function paintChrome(ctx, f, box, { logo, logoH, eyebrow = "" } = {}) {
  if (box.overlay) {
    scrim(ctx, f, f.frame, f.logoTop + logoH + f.blockGap * 0.6, "top");
    scrim(ctx, f, f.h - f.pad * 1.9, f.pad * 1.9 - f.frame, "bottom");
  }
  if (logo) ctx.drawImage(logo, (f.w - f.logoW) / 2, f.logoTop, f.logoW, logoH);
  if (eyebrow) {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = THEME.muted;
    ctx.font = `400 ${f.eyebrow}px 'JetBrains Mono', monospace`;
    tracked(
      ctx,
      eyebrow.toUpperCase(),
      f.w / 2,
      f.logoTop + logoH + f.eyebrow * 1.7,
      f.eyebrow * 0.34
    );
  }
  signature(ctx, f);
}

export function clipTo(ctx, box) {
  roundedPath(ctx, box.x, box.y, box.w, box.h, box.radius);
  ctx.clip();
}

/* Le grafiche si scaricano una volta sola: ogni ridisegno dell'anteprima
   riusa la stessa immagine invece di richiederla. */
const templateCache = new Map();
function loadTemplate(src) {
  if (!templateCache.has(src)) {
    const p = loadImage(assetUrl(src)).then((img) => {
      if (!img) templateCache.delete(src); // se fallisce si riprova la volta dopo
      return img;
    });
    templateCache.set(src, p);
  }
  return templateCache.get(src);
}

/* Le anteprime si ridisegnano a ogni modifica, e ogni disegno aspetta
   qualcosa (la grafica, i font): uno partito prima può finire dopo. Per
   questo si disegna su un canvas a parte e si copia su quello visibile solo
   se nel frattempo non ne è partito un altro. La copia è pixel per pixel,
   alla stessa misura: nessuna perdita. */
export function scratchCanvas() {
  return document.createElement("canvas");
}

export function present(target, source) {
  target.width = source.width;
  target.height = source.height;
  target.getContext("2d").drawImage(source, 0, 0);
}

export async function enItaliaLogo() {
  return loadImage(assetUrl("icons/enitalia.png"));
}

/* Comodità per chi disegna una card sola: sfondo, geometria e cornice
   insieme, con il disegno della cornice rimandato a dopo il media. */
/* Le tre modalità dei fiorellini, rifatte dentro la zona libera di una
   grafica PNG (tra il logo e le scritte in basso):
     - cornice fissa: riquadro con gli stessi margini ai lati dei fiorellini
       (f.pad, 96 px su 1080) e gli angoli arrotondati, uguale su tutte le card;
     - cornice adattiva: larga come la zona meno un po' di bordo ai lati,
       alta quanto serve alla foto, centrata; se la foto è troppo alta si
       stringe invece di tagliarla. La foto non si taglia mai;
     - a tutto schermo: tutta la zona, da bordo a bordo. Logo e scritte delle
       grafiche sono nel disegno, quindi restano visibili sopra e sotto. */
export function rasterLayout(f, template, { mode = "cornice", aspect = 1 } = {}) {
  const k = f.w / template.w;
  const [x1, y1, x2, y2] = template.media;
  const zone = { x: x1 * k, y: y1 * k, w: (x2 - x1) * k, h: (y2 - y1) * k };
  const ownRadius = (template.radius || 0) * k;

  if (mode === "pieno") return { ...zone, radius: ownRadius, overlay: false };

  if (mode === "adatta") {
    // un po' di bordo ai lati (48 px su 1080), così la foto non tocca i margini
    const side = f.pad * 0.5;
    const left = Math.max(zone.x, side);
    const right = Math.min(zone.x + zone.w, f.w - side);
    let w = right - left;
    let h = w / aspect;
    if (h > zone.h) {
      h = zone.h;
      w = h * aspect;
    }
    return {
      x: left + (right - left - w) / 2,
      y: zone.y + (zone.h - h) / 2,
      w,
      h,
      radius: Math.max(ownRadius, f.pad * 0.12),
      overlay: false,
    };
  }

  // "cornice"
  const left = Math.max(zone.x, f.pad);
  const right = Math.min(zone.x + zone.w, f.w - f.pad);
  return {
    x: left,
    y: zone.y,
    w: right - left,
    h: zone.h,
    radius: Math.max(ownRadius, f.pad * 0.16),
    overlay: false,
  };
}

export async function drawTemplate(
  ctx,
  f,
  { seed = 0, eyebrow = "", mode = "cornice", aspect = 1, template = null } = {}
) {
  /* Una grafica Blood Saga: il PNG fa da sfondo, il media va nella sua zona
     libera. Logo e scritte sono già nel disegno, quindi dopo il media non
     c'è niente da aggiungere. Se il file non si carica si ripiega sui
     fiorellini invece di uscire con una card vuota. */
  if (template && template.src) {
    const img = await loadTemplate(template.src);
    if (img) {
      ctx.drawImage(img, 0, 0, f.w, f.h);
      const box = { ...rasterLayout(f, template, { mode, aspect }), bg: template.bg, ink: template.ink };
      return { media: box, finish: () => {}, clip: () => clipTo(ctx, box) };
    }
  }

  const logo = await enItaliaLogo();
  const logoH = logo ? (logo.height / logo.width) * f.logoW : 0;
  const box = { ...layout(f, { mode, aspect, logoH }), bg: "#FFFFFF", ink: "#141414" };

  paintBackground(ctx, f, seed);

  return {
    media: box,
    finish: () => paintChrome(ctx, f, box, { logo, logoH, eyebrow }),
    clip: () => clipTo(ctx, box),
  };
}
