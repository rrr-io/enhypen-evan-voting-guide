import { useEffect, useRef, useState } from "react";
import { composeYouTube, canvasToFile, readImage } from "./lib/compose";
import { SCALES } from "./lib/frame";
import { videoId, loadThumb, canExport } from "./lib/youtube";
import { saveAll } from "./lib/save";

/* Incolli il link, esce la storia con la miniatura già dentro. */

export default function YouTubeStory() {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [eyebrow, setEyebrow] = useState("nuovo video");
  const [scale, setScale] = useState(SCALES[0].k);
  const [thumb, setThumb] = useState(null); // { image, name, origin }
  const [state, setState] = useState("vuoto"); // vuoto | cerco | pronto | fallito
  const [blocked, setBlocked] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const dropRef = useRef(null);

  const id = videoId(url);

  useEffect(() => {
    if (!id) {
      setThumb(null);
      setState(url.trim() ? "fallito" : "vuoto");
      return;
    }
    let alive = true;
    setState("cerco");
    loadThumb(id).then((res) => {
      if (!alive) return;
      setThumb(res);
      setState(res ? "pronto" : "fallito");
    });
    return () => {
      alive = false;
    };
  }, [id, url]);

  useEffect(() => {
    if (!ref.current) return;
    let alive = true;
    composeYouTube(ref.current, { image: thumb?.image, scale, title, eyebrow }).then(() => {
      if (alive) setBlocked(!canExport(ref.current));
    });
    return () => {
      alive = false;
    };
  }, [thumb, scale, title, eyebrow]);

  const save = async () => {
    setBusy(true);
    setNote("");
    try {
      const file = await canvasToFile(ref.current, `enhypenitalia-storia-${id || "video"}`);
      if (!file) throw new Error("il browser non ha prodotto l'immagine");
      const how = await saveAll([file], "enhypenitalia-storia");
      setNote(how === "share" ? 'Scegli "Salva immagine" nel foglio di condivisione.' : "");
    } catch (err) {
      setNote(
        `Non è riuscito: ${err.message}. Di solito vuol dire che la miniatura arriva da YouTube ` +
          `senza permesso di esportarla: vedi la nota sul proxy in MAKE-ASSETS.md, oppure ` +
          `trascina qui la miniatura salvata a mano.`
      );
    }
    setBusy(false);
  };

  const manual = async (fileList) => {
    const file = [...fileList].find((f) => f.type.startsWith("image/"));
    if (!file) return;
    try {
      setThumb({ image: await readImage(file), name: file.name, origin: "a mano" });
      setState("pronto");
    } catch (err) {
      setNote(err.message);
    }
  };

  return (
    <section className="panel">
      <div className="controls">
        <Row label="Link del video">
          <input
            className="text"
            type="url"
            inputMode="url"
            value={url}
            placeholder="https://youtu.be/…"
            onChange={(e) => setUrl(e.target.value)}
          />
        </Row>
        <Row label="Titolo sotto">
          <input
            className="text"
            type="text"
            value={title}
            placeholder="facoltativo"
            maxLength={90}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Row>
        <Row label="Scritta sopra">
          <input
            className="text"
            type="text"
            value={eyebrow}
            maxLength={40}
            onChange={(e) => setEyebrow(e.target.value)}
          />
        </Row>
        <Row label="Risoluzione">
          <div className="chips">
            {SCALES.map((s) => (
              <button
                key={s.id}
                className={`chip ${scale === s.k ? "chip-on" : ""}`}
                aria-pressed={scale === s.k}
                onClick={() => setScale(s.k)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Row>
      </div>

      <p className="state">
        {state === "cerco" && "Cerco la miniatura…"}
        {state === "pronto" &&
          thumb &&
          `Miniatura ${thumb.name} · ${thumb.image.width}×${thumb.image.height} · presa ${thumb.origin}`}
        {state === "fallito" &&
          (id
            ? "La miniatura non si è caricata. Trascinala qui sotto e la metto dentro lo stesso."
            : url.trim()
            ? "Questo link non sembra un video YouTube."
            : "")}
      </p>

      {blocked && (
        <p className="note">
          La miniatura si vede ma il browser non lascia esportarla, perché arriva da un altro
          dominio senza permesso. Serve la riga di proxy nel Caddyfile (sta in MAKE-ASSETS.md),
          oppure trascina qui la miniatura salvata a mano.
        </p>
      )}

      <div
        className="drop drop-small"
        ref={dropRef}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          manual(e.dataTransfer.files);
        }}
        onClick={() => dropRef.current?.querySelector("input")?.click()}
        role="button"
        tabIndex={0}
      >
        <span>…oppure metti qui una miniatura tua</span>
        <input
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            manual(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="grid grid-one">
        <figure className="card">
          <canvas ref={ref} />
        </figure>
      </div>

      <div className="actions">
        <button className="go" onClick={save} disabled={busy || !thumb}>
          {busy ? "Preparo…" : "Salva la storia"}
        </button>
      </div>
      {note && <p className="note">{note}</p>}
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="row">
      <span className="row-label">{label}</span>
      {children}
    </div>
  );
}
