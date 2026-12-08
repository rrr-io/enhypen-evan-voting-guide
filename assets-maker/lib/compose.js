/* Mette una foto dentro il template e restituisce il file pronto.

   Regola che vale ovunque qui dentro: la sorgente non viene mai ingrandita.
   Se una foto è più piccola dell'area in cui deve stare, il risultato lo dice
   invece di gonfiarla e farla sembrare sfocata. */

import { FORMATS, scaleFormat, drawTemplate, coverRect, containRect, waitForFonts } from "./frame";

export const FITS = {
  cover: "cover", // riempie l'area, taglia quel che avanza
  contain: "contain", // entra tutta, resta il fondo attorno
};

/* Quanti pixel della sorgente finiscono davvero nel riquadro: sotto 1 si sta
   ingrandendo, e la foto perderà definizione. */
export function sourceQuality(img, box, fit) {
  if (!img) return 1;
  const r = fit === FITS.contain ? containRect(img, box) : coverRect(img, box);
  return 1 / r.scale;
}

export async function composePhoto(
  canvas,
  { image, format = "post", scale = 1, fit = FITS.cover, mode = "cornice", eyebrow = "", seed = 0 }
) {
  const f = scaleFormat(FORMATS[format] || FORMATS.post, scale);
  canvas.width = Math.round(f.w);
  canvas.height = Math.round(f.h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  await waitForFonts();
  const aspect = image ? image.width / image.height : 1;
  const tpl = await drawTemplate(ctx, f, { seed, eyebrow, mode, aspect });

  if (image) {
    const box = tpl.media;
    /* Con la cornice adattiva il riquadro ha già le proporzioni della foto,
       quindi la si appoggia dentro senza tagliare niente. */
    const r =
      mode === "adatta"
        ? box
        : fit === FITS.contain
        ? containRect(image, box)
        : coverRect(image, box);
    ctx.save();
    tpl.clip();
    if (fit === FITS.contain && mode !== "adatta") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(box.x, box.y, box.w, box.h);
    }
    ctx.drawImage(image, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  tpl.finish();
  return { canvas, media: tpl.media };
}

/* La storia con la miniatura di un video YouTube.

   La miniatura è 16:9 e al massimo 1280 px di larghezza: si mette alla
   larghezza dell'area e la si centra, invece di stirarla per riempire tutta
   l'altezza della storia, che la ridurrebbe a una poltiglia. Anche a 1440 px
   l'area resta sotto i 1280 della sorgente, quindi non si ingrandisce mai. */
export async function composeYouTube(
  canvas,
  { image, scale = 1, title = "", eyebrow = "", seed = 0 }
) {
  const f = scaleFormat(FORMATS.story, scale);
  canvas.width = Math.round(f.w);
  canvas.height = Math.round(f.h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  await waitForFonts();
  const tpl = await drawTemplate(ctx, f, { seed, eyebrow, mode: "cornice" });
  const box = tpl.media;

  if (image) {
    const w = Math.min(box.w, image.width);
    const h = (image.height / image.width) * w;
    const x = box.x + (box.w - w) / 2;

    /* Il titolo si misura prima, così miniatura e titolo stanno al centro
       dell'area come un blocco unico invece di pendere verso il basso. */
    const titleSize = f.name * 1.25;
    let titleLines = [];
    if (title) {
      ctx.font = `600 ${titleSize}px 'Instrument Sans', sans-serif`;
      let line = "";
      for (const word of title.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > box.w) {
          titleLines.push(line);
          line = word;
        } else line = next;
      }
      if (line) titleLines.push(line);
      titleLines = titleLines.slice(0, 3);
    }
    const titleH = titleLines.length ? f.blockGap * 1.5 + titleLines.length * titleSize * 1.3 : 0;
    const y = box.y + (box.h - (h + titleH)) / 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.18)";
    ctx.shadowBlur = f.pad * 0.25;
    ctx.shadowOffsetY = f.pad * 0.08;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    ctx.drawImage(image, x, y, w, h);

    // bottone play, per far capire che è un video
    const r = Math.min(w, h) * 0.13;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.33, cy - r * 0.48);
    ctx.lineTo(cx + r * 0.52, cy);
    ctx.lineTo(cx - r * 0.33, cy + r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (titleLines.length) {
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#141414";
      ctx.font = `600 ${titleSize}px 'Instrument Sans', sans-serif`;
      let ty = y + h + f.blockGap * 1.5 + titleSize * 0.8;
      for (const l of titleLines) {
        ctx.fillText(l, f.w / 2, ty);
        ty += titleSize * 1.3;
      }
    }
  }

  tpl.finish();
  return { canvas, media: box };
}

/* Il canvas diventa un file vero.
   JPEG per le foto: a 0.95 è indistinguibile e pesa un quinto del PNG, e
   comunque Instagram ricomprime tutto in caricamento. PNG per la grafica. */
export function canvasToFile(canvas, name, type = "image/jpeg", quality = 0.95) {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return resolve(null);
        const ext = type === "image/png" ? "png" : "jpg";
        resolve(new File([blob], `${name}.${ext}`, { type }));
      },
      type,
      quality
    );
  });
}

/* Legge un file scelto dall'utente come immagine disegnabile. */
export function readImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Non riesco a leggere ${file.name}`));
    };
    img.src = url;
  });
}
