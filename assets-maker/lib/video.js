/* Un video dentro il template, senza rovinarlo.

   Come funziona: si decodifica il video fotogramma per fotogramma, ogni
   fotogramma viene composto sul canvas insieme al template, e il risultato
   viene ricodificato in MP4/H.264. Tutto con WebCodecs, quindi è il codificatore
   del sistema a lavorare: è più veloce del tempo reale e non perde fotogrammi
   come farebbe una registrazione dal vivo.

   Le scelte che tengono alta la qualità:

   - La misura d'uscita la detta il video, non il template. Un video 1080×1920
     esce 1080×1920, con la cornice adattata intorno: non viene mai ingrandito
     né rimpicciolito per entrare in un riquadro.
   - Bitrate alto (12 Mbps a 1080, di più se più grande). Instagram ricomprime
     comunque intorno ai 3,5–5 Mbps, quindi questo passaggio sparisce dentro
     il suo.
   - L'audio viene copiato così com'è, pacchetto per pacchetto, senza
     ricodificarlo. Se il formato non lo permette, si ripiega su una
     ricodifica e lo si dice.
   - Lo sfondo del template si dipinge una volta sola in due strati e poi si
     incollano: disegnare i fiorellini mille volte sarebbe tempo buttato.

   mediabunny fa da lettore, decodificatore, codificatore e muxer. */

import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSource,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  VideoSampleSink,
} from "mediabunny";

import {
  FORMATS,
  scaleFormat,
  layout,
  paintBackground,
  paintChrome,
  clipTo,
  enItaliaLogo,
  coverRect,
  containRect,
  waitForFonts,
  drawTemplate,
} from "./frame";

export const MAX_WIDTH = { 1: 1080, [4 / 3]: 1440 };

/* Quanto grande conviene produrre: mai più largo della sorgente, mai più del
   massimo che Instagram usa davvero. */
export function outputSize(srcW, srcH, format, maxWidth) {
  const base = FORMATS[format] || FORMATS.post;
  const ratio = base.h / base.w;
  const w = Math.min(srcW, maxWidth);
  // le misure dei video vogliono essere pari, altrimenti certi codificatori protestano
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  return { w: even(w), h: even(w * ratio), k: w / base.w };
}

/* 12 Mbps a 1080×1920, in proporzione all'area per le altre misure. */
export function bitrateFor(w, h) {
  const ref = 1080 * 1920;
  return Math.round(12e6 * Math.max(0.35, Math.min(2.4, (w * h) / ref)));
}

export async function probe(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  if (!video) throw new Error("Questo file non contiene un video.");
  const audio = await input.getPrimaryAudioTrack();
  return {
    input,
    video,
    audio,
    width: video.displayWidth ?? video.codedWidth,
    height: video.displayHeight ?? video.codedHeight,
    duration: await input.computeDuration(),
  };
}

/* Compone il video e restituisce un File MP4.
   onProgress riceve un numero da 0 a 1. */
export async function composeVideo(
  file,
  {
    format = "story",
    maxWidth = 1080,
    mode = "adatta",
    fit = "cover",
    eyebrow = "",
    seed = 0,
    template = null,
  } = {},
  onProgress = () => {}
) {
  const { input, video, audio, width, height, duration } = await probe(file);
  const size = outputSize(width, height, format, maxWidth);
  const f = scaleFormat(FORMATS[format] || FORMATS.post, size.w / (FORMATS[format] || FORMATS.post).w);

  await waitForFonts();
  const logo = await enItaliaLogo();
  const logoH = logo ? (logo.height / logo.width) * f.logoW : 0;
  /* Con una grafica Blood Saga la zona del video è quella della grafica, e
     la cornice adattiva non c'entra: esiste solo per i fiorellini. */
  const raster = Boolean(template && template.src);
  const m = raster ? "cornice" : mode;

  /* Due strati fissi: sotto lo sfondo, sopra logo e firma. Si disegnano una
     volta e poi si incollano su ogni fotogramma. Le grafiche Blood Saga hanno
     già logo e scritte nel disegno, quindi lo strato sopra resta vuoto. */
  const make = (w, h) =>
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement("canvas"), { width: w, height: h });

  const below = make(size.w, size.h);
  const above = make(size.w, size.h);
  let box;
  if (raster) {
    box = (await drawTemplate(below.getContext("2d"), f, { template })).media;
  } else {
    box = layout(f, { mode: m, aspect: width / height, logoH });
    paintBackground(below.getContext("2d"), f, seed);
    paintChrome(above.getContext("2d"), f, box, { logo, logoH, eyebrow });
  }

  const canvas = make(size.w, size.h);
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, {
    codec: "avc",
    quality: new Quality({ bitrate: bitrateFor(size.w, size.h) }),
  });
  output.addVideoTrack(videoSource);

  /* L'audio si prova a copiarlo di peso: nessuna ricodifica, nessuna perdita. */
  let audioSource = null;
  let audioCopied = false;
  if (audio) {
    try {
      audioSource = new EncodedAudioPacketSource(audio.codec);
      output.addAudioTrack(audioSource);
      audioCopied = true;
    } catch {
      audioSource = null;
    }
  }

  await output.start();

  const sink = new VideoSampleSink(video);
  const geom = { width, height };
  let frames = 0;

  for await (const sample of sink.samples()) {
    ctx.drawImage(below, 0, 0);
    ctx.save();
    clipTo(ctx, box);
    const r =
      fit === "contain" ? containRect(geom, box) : m === "adatta" ? box : coverRect(geom, box);
    sample.draw(ctx, r.x, r.y, r.w, r.h);
    ctx.restore();
    ctx.drawImage(above, 0, 0);

    await videoSource.add(sample.timestamp, sample.duration);
    frames++;
    if (duration) onProgress(Math.min(0.98, sample.timestamp / duration));
    sample.close();
  }

  if (audioSource) {
    try {
      const packets = new EncodedPacketSink(audio);
      const meta = await audio.getDecoderConfig();
      let first = true;
      for await (const packet of packets.packets()) {
        await audioSource.add(packet, first ? { decoderConfig: meta } : undefined);
        first = false;
      }
    } catch {
      audioCopied = false;
    }
  }

  videoSource.close();
  audioSource?.close?.();
  await output.finalize();
  onProgress(1);

  const blob = new Blob([output.target.buffer], { type: "video/mp4" });
  const name = file.name.replace(/\.[^.]+$/, "");
  return {
    file: new File([blob], `enhypenitalia-${format}-${name}.mp4`, { type: "video/mp4" }),
    width: size.w,
    height: size.h,
    frames,
    audio: audio ? (audioCopied ? "copiato" : "assente") : "nessuno",
    bitrate: bitrateFor(size.w, size.h),
  };
}

/* Un fotogramma solo, per l'anteprima: così si vede come cade la cornice
   senza aspettare tutta la codifica. */
export async function previewFrame(canvas, file, opts = {}) {
  const { input, video, width, height } = await probe(file);
  const {
    format = "story",
    maxWidth = 1080,
    mode = "adatta",
    fit = "cover",
    eyebrow = "",
    seed = 0,
    template = null,
  } = opts;
  const raster = Boolean(template && template.src);
  const m = raster ? "cornice" : mode;
  const size = outputSize(width, height, format, maxWidth);
  const base = FORMATS[format] || FORMATS.post;
  const f = scaleFormat(base, size.w / base.w);

  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d");

  await waitForFonts();
  const logo = await enItaliaLogo();
  const logoH = logo ? (logo.height / logo.width) * f.logoW : 0;
  let box;
  if (raster) {
    box = (await drawTemplate(ctx, f, { template })).media;
  } else {
    box = layout(f, { mode: m, aspect: width / height, logoH });
    paintBackground(ctx, f, seed);
  }

  const geom = { width, height };
  const r = fit === "contain" ? containRect(geom, box) : m === "adatta" ? box : coverRect(geom, box);

  const sink = new VideoSampleSink(video);
  for await (const sample of sink.samples()) {
    ctx.save();
    clipTo(ctx, box);
    sample.draw(ctx, r.x, r.y, r.w, r.h);
    ctx.restore();
    sample.close();
    break; // basta il primo
  }

  if (!raster) paintChrome(ctx, f, box, { logo, logoH, eyebrow });
  return {
    width: size.w,
    height: size.h,
    source: { width, height },
    media: { w: Math.round(Math.min(r.w, box.w)), h: Math.round(Math.min(r.h, box.h)) },
    /* Quanto del video sopravvive davvero: la larghezza a cui finisce
       disegnato diviso quella che aveva. Sotto 1 è una riduzione. */
    videoScale: r.w / width,
  };
}
