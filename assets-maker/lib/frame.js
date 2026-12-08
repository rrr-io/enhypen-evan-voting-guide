/* Il template dei post e delle storie, riusato dal sito.

   Cornice, fiorellini, logo e firma vengono da src/lib/cardImage.js: se un
   giorno cambia il template lì, cambia anche qui, non ci sono due copie.

   Qui si aggiunge solo quello che serve a questo modulo: ridimensionare il
   template a una risoluzione più alta, e ricavare l'area in cui mettere la
   foto. */

import {
  THEME,
  FORMATS,
  background,
  drawFooter,
  loadImage,
  tracked,
  waitForFonts,
} from "../../src/lib/cardImage";

export { THEME, FORMATS, waitForFonts, loadImage };

export const assetUrl = (p) => `${import.meta.env.BASE_URL}${p}`;

/* Quante volte 1080 di larghezza. Instagram non usa più di 1440 px in
   larghezza per il feed, quindi oltre 1.33 si occupa spazio per niente. */
export const SCALES = [
  { id: "1", k: 1, label: "1080 px" },
  { id: "1.33", k: 4 / 3, label: "1440 px" },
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

/* Copre il riquadro ritagliando quel che avanza, senza mai deformare. */
export function coverRect(img, box) {
  const s = Math.max(box.w / img.width, box.h / img.height);
  const w = img.width * s;
  const h = img.height * s;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, scale: s };
}

/* Entra tutta dentro il riquadro, lasciando margine dove serve. */
export function containRect(img, box) {
  const s = Math.min(box.w / img.width, box.h / img.height);
  const w = img.width * s;
  const h = img.height * s;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, scale: s };
}

function roundedPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* Velo chiaro dietro al logo e alla firma, per quando la foto arriva fino al
   bordo e il rosso non si leggerebbe. */
function scrim(ctx, f, y, h, from) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  const stops = from === "top" ? [0, 1] : [1, 0];
  g.addColorStop(stops[0], "rgba(255,255,255,.92)");
  g.addColorStop(stops[1], "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(f.frame, y, f.w - f.frame * 2, h);
}

/* Disegna cornice, logo e firma, e torna il riquadro in cui va la foto.

   mode "cornice": la foto sta dentro i margini, su sfondo a fiorellini.
   mode "pieno":   la foto arriva fino al bordo rosso e logo e firma le stanno
                   sopra. È il modo che conserva più pixel, perché la foto non
                   viene rimpicciolita per far posto ai margini. */
export async function drawTemplate(ctx, f, { seed = 0, eyebrow = "", mode = "cornice" } = {}) {
  background(ctx, f, seed);

  const logo = await loadImage(assetUrl("icons/enitalia.png"));
  const logoH = logo ? (logo.height / logo.width) * f.logoW : 0;

  let media;
  if (mode === "pieno") {
    media = {
      x: f.frame,
      y: f.frame,
      w: f.w - f.frame * 2,
      h: f.h - f.frame * 2,
      radius: 0,
      overlay: true,
    };
  } else {
    const top = f.logoTop + logoH + (eyebrow ? f.eyebrow * 2.4 : 0) + f.blockGap * 0.7;
    const bottom = f.h - f.pad * 1.5;
    media = {
      x: f.pad,
      y: top,
      w: f.w - f.pad * 2,
      h: bottom - top,
      radius: f.pad * 0.16,
      overlay: false,
    };
  }

  return {
    media,
    /* Il contorno si disegna dopo la foto, altrimenti ci finisce sotto. */
    finish() {
      if (media.overlay) {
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
      drawFooter(ctx, f);
    },
    /* Ritaglia sull'area della foto, per gli angoli smussati. */
    clip() {
      if (media.radius) roundedPath(ctx, media.x, media.y, media.w, media.h, media.radius);
      else ctx.rect(media.x, media.y, media.w, media.h);
      ctx.clip();
    },
  };
}
