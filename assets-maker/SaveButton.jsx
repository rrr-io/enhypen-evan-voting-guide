import { useEffect, useMemo, useRef, useState } from "react";
import { deviceCanShare, shareNow, downloadEach } from "./lib/save";

/* Il salvataggio in due tempi, uguale per tutte le schede.

   Primo tocco: prepara i file (comporre le card, scaricare le foto: è la
   parte lenta). Secondo tocco: apre il foglio di condivisione, e lo fa senza
   nessun await in mezzo, altrimenti iOS considera il gesto scaduto e si
   rifiuta di aprirlo.

   Sul computer, dove il foglio non esiste, il primo tocco prepara e scarica
   i file uno per uno.

   `prepare` torna un array di File. `resetKey` cambia quando cambiano le
   impostazioni: i file già pronti non valgono più e si riparte. */

export default function SaveButton({ prepare, ready, resetKey, disabled, idleLabel, count = 1 }) {
  const canShare = useMemo(deviceCanShare, []);
  /* `ready` è per chi i file ce li ha già pronti, come il video appena
     composto: in quel caso si salta la prima fase e basta un tocco. */
  const [files, setFiles] = useState(ready || null);
  const [phase, setPhase] = useState(ready ? "ready" : "idle"); // idle | preparing | ready | sharing
  const [note, setNote] = useState("");
  const alive = useRef(true);

  useEffect(() => () => (alive.current = false), []);

  // cambiate le impostazioni, quello che era pronto non lo è più
  useEffect(() => {
    setFiles(ready || null);
    setPhase(ready ? "ready" : "idle");
    setNote("");
  }, [resetKey, ready]);

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const run = async () => {
    setPhase("preparing");
    setNote("");
    let made;
    try {
      made = await prepare();
    } catch (err) {
      if (!alive.current) return;
      setPhase("idle");
      setNote(`Non è riuscito: ${err.message}`);
      return;
    }
    if (!alive.current) return;
    if (!made || made.length === 0) {
      setPhase("idle");
      setNote("Non c'è niente da salvare.");
      return;
    }

    if (!canShare) {
      await downloadEach(made);
      if (!alive.current) return;
      setPhase("idle");
      setNote(
        `Questo browser non ha il foglio di condivisione, quindi ${plural(
          made.length,
          "file è stato scaricato",
          "file sono stati scaricati"
        )}. Dal telefono finiscono direttamente in Galleria.`
      );
      return;
    }

    setFiles(made);
    setPhase("ready");
  };

  /* Niente async qui dentro: il gesto deve arrivare intatto a navigator.share. */
  const send = () => {
    setPhase("sharing");
    shareNow(files)
      .then(() => {
        if (!alive.current) return;
        setPhase("ready");
        setNote("");
      })
      .catch((err) => {
        if (!alive.current) return;
        setPhase("ready");
        if (err && err.name === "AbortError") return; // chiuso apposta
        setNote(
          err && err.name === "NotAllowedError"
            ? "Il telefono non ha aperto il foglio di condivisione. Riprova toccando di nuovo."
            : `Il foglio di condivisione non si è aperto: ${err?.message || err}`
        );
      });
  };

  return (
    <>
      <div className="actions">
        {(phase === "ready" || phase === "sharing") && canShare ? (
          <>
            <button className="go go-ready" onClick={send} disabled={phase === "sharing"}>
              {phase === "sharing" ? "Apro…" : `Salva in Galleria`}
            </button>
            <span className="hint">
              {plural(files.length, "immagine pronta", "immagini pronte")} · scegli «Salva
              {files.length === 1 ? " immagine" : " immagini"}» nel foglio che si apre
            </span>
          </>
        ) : (
          <>
            <button
              className="go"
              onClick={files && !canShare ? () => downloadEach(files) : run}
              disabled={disabled || phase === "preparing"}
            >
              {phase === "preparing"
                ? "Preparo…"
                : files && !canShare
                ? "Scarica"
                : idleLabel || `Prepara ${count}`}
            </button>
            <span className="hint">
              {canShare
                ? "Poi un secondo tocco le manda in Galleria, tutte insieme."
                : "Su computer i file si scaricano uno per uno: la Galleria è solo sul telefono."}
            </span>
          </>
        )}
      </div>
      {note && <p className="note">{note}</p>}
    </>
  );
}
