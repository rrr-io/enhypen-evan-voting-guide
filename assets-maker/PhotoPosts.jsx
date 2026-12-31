import { useCallback, useEffect, useRef, useState } from "react";
import { composePhoto, canvasToFile, readImage, sourceQuality, FITS } from "./lib/compose";
import { FORMATS, SCALES, MODES, scratchCanvas, present } from "./lib/frame";
import SaveButton from "./SaveButton";
import TemplatePicker, { useTemplateChoice } from "./TemplatePicker";

/* Carichi N foto, escono N post con lo stesso template e la stessa inquadratura,
   e si salvano tutti insieme. */

let nextId = 1;

export default function PhotoPosts() {
  const [items, setItems] = useState([]);
  const [format, setFormat] = useState("post");
  const [scale, setScale] = useState(SCALES[1].k);
  const [fit, setFit] = useState(FITS.cover);
  const [mode, setMode] = useState("adatta");
  const [eyebrow, setEyebrow] = useState("");
  const [pickTemplate, setTemplate] = useTemplateChoice();
  const template = pickTemplate(format);
  const builtin = !template.src; // solo i fiorellini hanno cornice adattiva e scritta
  const fileRef = useRef(null);

  const add = useCallback(async (fileList) => {
    const files = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    const loaded = await Promise.all(
      files.map(async (file) => {
        try {
          return { id: nextId++, file, image: await readImage(file), error: null };
        } catch (err) {
          return { id: nextId++, file, image: null, error: err.message };
        }
      })
    );
    setItems((prev) => [...prev, ...loaded]);
  }, []);

  const onDrop = (e) => {
    e.preventDefault();
    add(e.dataTransfer.files);
  };

  const remove = (id) => setItems((prev) => prev.filter((i) => i.id !== id));

  const render = async () => {
    const canvas = document.createElement("canvas");
    const out = [];
    for (const [i, item] of items.entries()) {
      if (!item.image) continue;
      await composePhoto(canvas, {
        image: item.image,
        format,
        scale,
        fit,
        mode,
        eyebrow,
        seed: i,
        template,
      });
      const name = `enhypenitalia-${format}-${String(i + 1).padStart(2, "0")}`;
      const file = await canvasToFile(canvas, name);
      if (file) out.push(file);
    }
    return out;
  };

  const ready = items.filter((i) => i.image);

  return (
    <section className="panel">
      <div
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
      >
        <strong>Scegli le foto</strong>
        <span>o trascinale qui · se ne scegli più di una esce un post per ciascuna</span>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            add(e.target.files);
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
              ["post", `Post ${FORMATS.post.w}×${FORMATS.post.h}`],
              ["story", `Storia ${FORMATS.story.w}×${FORMATS.story.h}`],
            ]}
          />
        </Row>
        <Row label="Risoluzione">
          <Chips
            value={scale}
            onChange={setScale}
            options={SCALES.map((s) => [s.k, s.label])}
          />
        </Row>
        <Row label="Inquadratura">
          <Chips
            value={fit}
            onChange={setFit}
            options={[
              [FITS.cover, "Riempie, taglia i bordi"],
              [FITS.contain, "Tutta la foto"],
            ]}
          />
        </Row>
        <TemplatePicker format={format} value={template} onChange={(id) => setTemplate(format, id)} />
        {builtin && (
          <>
            <Row label="Cornice">
              <Chips
                value={mode}
                onChange={setMode}
                options={MODES.map((m) => [m.id, m.label])}
              />
            </Row>
            <Row label="Scritta sopra">
              <input
                className="text"
                type="text"
                value={eyebrow}
                placeholder="facoltativa, es. comeback day"
                maxLength={40}
                onChange={(e) => setEyebrow(e.target.value)}
              />
            </Row>
          </>
        )}
      </div>

      {ready.length > 0 && (
        <>
          <div className="grid">
            {items.map((item, i) => (
              <Preview
                key={item.id}
                item={item}
                index={i}
                format={format}
                scale={scale}
                fit={fit}
                mode={mode}
                eyebrow={eyebrow}
                template={template}
                onRemove={() => remove(item.id)}
              />
            ))}
          </div>

          <SaveButton
            prepare={render}
            resetKey={`${format}:${template.id}:${scale}:${fit}:${mode}:${eyebrow}:${items.map((i) => i.id).join(",")}`}
            count={ready.length}
            idleLabel={`Prepara ${ready.length} ${ready.length === 1 ? "immagine" : "immagini"}`}
          />
        </>
      )}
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

function Preview({ item, index, format, scale, fit, mode, eyebrow, template, onRemove }) {
  const ref = useRef(null);
  const [quality, setQuality] = useState(1);

  useEffect(() => {
    if (!ref.current || !item.image) return;
    let alive = true;
    const scratch = scratchCanvas();
    composePhoto(scratch, {
      image: item.image,
      format,
      scale,
      fit,
      mode,
      eyebrow,
      seed: index,
      template,
    }).then(({ media }) => {
      if (!alive || !ref.current) return;
      present(ref.current, scratch);
      setQuality(sourceQuality(item.image, media, fit));
    });
    return () => {
      alive = false;
    };
  }, [item.image, index, format, scale, fit, mode, eyebrow, template]);

  if (item.error) {
    return (
      <figure className="card card-bad">
        <p>{item.error}</p>
        <button className="x" onClick={onRemove} aria-label="Togli">
          ×
        </button>
      </figure>
    );
  }

  return (
    <figure className="card">
      <canvas ref={ref} />
      <button className="x" onClick={onRemove} aria-label="Togli">
        ×
      </button>
      {quality < 0.98 && (
        <figcaption className="warn">
          Questa foto è più piccola dell'area: viene ingrandita del{" "}
          {Math.round((1 / quality - 1) * 100)}% e perde definizione.
        </figcaption>
      )}
    </figure>
  );
}
