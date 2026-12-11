/* Salvare le immagini in galleria.

   Il foglio di condivisione è l'unico modo che un sito ha di scrivere nel
   rullino: nessun browser dà accesso diretto alla galleria. Su iPhone compare
   "Salva N immagini" e finiscono in Foto tutte insieme, su Android lo stesso
   tramite Foto.

   La regola che decide tutta la struttura: navigator.share va chiamato DENTRO
   il gesto dell'utente. Preparare i file richiede tempo — comporre le card,
   scaricare le foto — e dopo quegli await il browser considera il gesto
   scaduto e rifiuta la condivisione. Per questo il salvataggio è in due tempi:
   prima si preparano i file, poi un secondo tocco apre il foglio senza niente
   in mezzo. Vedi SaveButton.jsx.

   Sul computer il foglio non esiste: lì i file si scaricano uno per uno. */

export function canShareFiles(files) {
  try {
    return Boolean(navigator.canShare && navigator.canShare({ files }));
  } catch {
    return false;
  }
}

/* Vero se questo browser può mandare immagini al foglio di condivisione.
   Si prova con un file finto, perché canShare vuole dei File veri. */
export function deviceCanShare() {
  return canShareFiles([new File([new Uint8Array(1)], "a.jpg", { type: "image/jpeg" })]);
}

/* Da chiamare direttamente nel gestore del clic: niente await prima, o il
   gesto è già scaduto e iOS rifiuta. Torna la promessa di navigator.share. */
export function shareNow(files) {
  return navigator.share({ files });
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

/* Ripiego per il computer: un file per volta, con una pausa in mezzo perché
   i browser bloccano i download a raffica. */
export async function downloadEach(files) {
  for (const [i, file] of files.entries()) {
    downloadBlob(file, file.name);
    if (i < files.length - 1) await new Promise((r) => setTimeout(r, 350));
  }
  return files.length;
}
