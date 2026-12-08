/* Salvare tutte le immagini in un colpo solo.

   Sul telefono si passa dal foglio di condivisione: su iPhone compare
   "Salva N immagini" e finiscono in Galleria insieme, su Android lo stesso
   tramite Foto. È l'unico modo che un sito ha di scrivere in galleria: nessun
   browser dà accesso diretto al rullino, quindi niente scorciatoie.

   Sul computer il foglio di condivisione non c'è: lì si scarica uno ZIP, fatto
   a mano senza librerie perché i JPEG sono già compressi e basta impacchettarli
   senza comprimere. */

export function canShareFiles(files) {
  try {
    return Boolean(navigator.canShare && navigator.canShare({ files }));
  } catch {
    return false;
  }
}

/* Torna "share" | "zip" | "single", cioè cosa è successo davvero. */
export async function saveAll(files, zipName) {
  if (files.length === 0) return "none";

  if (canShareFiles(files)) {
    try {
      await navigator.share({ files });
      return "share";
    } catch (err) {
      // l'utente ha annullato: non si ripiega sullo ZIP, l'ha chiuso apposta
      if (err && err.name === "AbortError") return "cancelled";
    }
  }

  if (files.length === 1) {
    downloadBlob(files[0], files[0].name);
    return "single";
  }

  downloadBlob(await zipStore(files), `${zipName}.zip`);
  return "zip";
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---- ZIP senza compressione (metodo "store") ---- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export async function zipStore(files) {
  const enc = new TextEncoder();
  const now = dosTime(new Date());
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const name = enc.encode(file.name);
    const data = new Uint8Array(await file.arrayBuffer());
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // versione necessaria
    local.setUint16(6, 0, true); // niente flag
    local.setUint16(8, 0, true); // metodo 0 = nessuna compressione
    local.setUint16(10, now.time, true);
    local.setUint16(12, now.date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);

    chunks.push(new Uint8Array(local.buffer), name, data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, now.time, true);
    dir.setUint16(14, now.date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, data.length, true);
    dir.setUint32(24, data.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);

    offset += 30 + name.length + data.length;
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: "application/zip",
  });
}
