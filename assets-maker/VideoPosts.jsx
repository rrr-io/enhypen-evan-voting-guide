import { useEffect, useRef, useState } from "react";
import { MODES, SCALES, scratchCanvas, present } from "./lib/frame";
import { composeVideo, previewFrame, outputSize, bitrateFor, MAX_WIDTH } from "./lib/video";
import SaveButton from "./SaveButton";
import TemplatePicker, { useTemplateChoice } from "./TemplatePicker";

/* Un video dentro il template. La misura d'uscita la detta il video. */

export default function VideoPosts() {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null);
  const [format, setFormat] = useState("story");
  const [maxWidth, setMaxWidth] = useState(1080);
  const [mode, setMode] = useState("adatta");
  const [eyebrow, setEyebrow] = useState("");
  /* Sulle grafiche Blood Saga la zona è fissa: di base il video ci entra
     tutto, senza tagli. */
  const [fit, setFit] = useState("contain");
  const [pickTemplate, setTemplate] = useTemplateChoice();
  const template = pickTemplate(format);
  const builtin = !template.src;
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [note, setNote] = useState("");
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  // i fiorellini hanno la cornice adattiva, che non taglia mai: l'inquadratura vale per le grafiche
  const opts = {
    format,
    maxWidth,
    mode,
    eyebrow: builtin ? eyebrow : "",
    fit: builtin ? "cover" : fit,
    template,
  };

  const pick = (list) => {
    const f = [...list].find((x) => x.type.startsWith("video/"));
    if (!f) return;
    setFile(f);
    setResult(null);
    setNote("");
  };

  /* L'anteprima si ridisegna da sola a ogni cambio di file o impostazione. */
  useEffect(() => {
    if (!file || !canvasRef.current) return;
    let alive = true;
    const scratch = scratchCanvas();
    previewFrame(scratch, file, opts)
      .then((got) => {
        if (!alive || !canvasRef.current) return;
        present(canvasRef.current, scratch);
        setInfo(got);
      })
      .catch((err) => {
        if (!alive) return;
        setNote(`Non riesco ad aprire il video: ${err.message}`);
        setInfo(null);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, format, maxWidth, mode, eyebrow, fit, template]);

  // cambiate le impostazioni, il video già composto non corrisponde più
  useEffect(() => setResult(null), [format, maxWidth, mode, eyebrow, fit, template]);

  const run = async () => {
    if (!file) return;
    setProgress(0);
    setNote("");
    setResult(null);
    try {
      const out = await composeVideo(file, opts, setProgress);
      setResult(out);
      setNote(
        `${out.width}×${out.height}, ${out.frames} fotogrammi, ${Math.round(
          out.bitrate / 1e6
        )} Mbps, audio ${out.audio}.`
      );
    } catch (err) {
      setNote(
        `Non è riuscito: ${err.message}. Se il browser è vecchio può non avere WebCodecs: ` +
          `serve Chrome, Edge, o Safari 26 in su.`
      );
    }
    setProgress(null);
  };

  const src = info?.source;
  const shrink = info?.videoScale ?? 1;

  return (
    <section className="panel">
      <div
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
      >
        <strong>{file ? file.name : "Scegli un video"}</strong>
        <span>
          o trascinalo qui · con i fiorellini la cornice si adatta al video
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="controls">
        <Row label="Formato">
          <Chips
            value={format}
            onChange={setFormat}
            options={[
              ["story", "Storia 9:16"],
              ["post", "Post 4:5"],
            ]}
          />
        </Row>
        <TemplatePicker format={format} value={template} onChange={(id) => setTemplate(format, id)} />
        {builtin ? (
          <Row label="Cornice">
            <Chips
              value={mode}
              onChange={setMode}
              options={MODES.map((m) => [m.id, m.label])}
            />
          </Row>
        ) : (
          <Row label="Inquadratura">
            <Chips
              value={fit}
              onChange={setFit}
              options={[
                ["contain", "Tutto il video"],
                ["cover", "Riempie, taglia i bordi"],
              ]}
            />
          </Row>
        )}
        <Row label="Larghezza max">
          <Chips
            value={maxWidth}
            onChange={setMaxWidth}
            options={SCALES.map((s) => [MAX_WIDTH[s.k], s.label])}
          />
        </Row>
        {builtin && (
          <Row label="Scritta sopra">
            <input
              className="text"
              type="text"
              value={eyebrow}
              placeholder="facoltativa"
              maxLength={40}
              onChange={(e) => setEyebrow(e.target.value)}
            />
          </Row>
        )}
      </div>

      {src && (
        <p className="state">
          Sorgente {src.width}×{src.height} · uscita {info.width}×{info.height} · il video
          occupa {info.media.w}×{info.media.h}{" "}
          {shrink >= 0.98
            ? "(resta alla sua misura)"
            : `(ridotto al ${Math.round(shrink * 100)}%)`}{" "}
          · {Math.round(bitrateFor(info.width, info.height) / 1e6)} Mbps
        </p>
      )}

      <div className="grid grid-one" style={{ display: file ? undefined : "none" }}>
        <figure className="card">
          <canvas ref={canvasRef} />
          <figcaption className="warn" style={{ color: "var(--muted)" }}>
            Primo fotogramma, per vedere come cade la cornice.
          </figcaption>
        </figure>
      </div>

      {progress !== null && (
        <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      <div className="actions">
        <button className="go" onClick={run} disabled={!file || progress !== null}>
          {progress !== null ? `Codifico… ${Math.round(progress * 100)}%` : "Componi il video"}
        </button>
      </div>

      {result && (
        <SaveButton ready={[result.file]} resetKey={result.file.name} idleLabel="Salva il video" />
      )}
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

function Chips({ value, onChange, options }) {
  return (
    <div className="chips">
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          className={`chip ${value === v ? "chip-on" : ""}`}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
