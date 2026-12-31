import { useState } from "react";
import { templatesFor, defaultTemplate, getTemplate } from "./lib/templates";
import { assetUrl } from "./lib/frame";

/* La scelta della grafica, ricordata per formato: se passi da post a storia e
   torni indietro ritrovi quella che avevi scelto. Si parte sempre dalle
   grafiche nuove (la prima della lista di ogni formato). */
export function useTemplateChoice() {
  const [chosen, setChosen] = useState({
    post: defaultTemplate("post"),
    story: defaultTemplate("story"),
  });
  const pick = (format) => getTemplate(format, chosen[format]);
  const set = (format, id) => setChosen((prev) => ({ ...prev, [format]: id }));
  return [pick, set];
}

export default function TemplatePicker({ format, value, onChange }) {
  return (
    <div className="row">
      <span className="row-label">Grafica</span>
      <div className="chips tpl-chips">
        {templatesFor(format).map((t) => {
          const on = t.id === value.id;
          return (
            <button
              key={t.id}
              className={`chip tpl-chip ${on ? "chip-on" : ""}`}
              aria-pressed={on}
              onClick={() => onChange(t.id)}
            >
              {t.src ? (
                <img src={assetUrl(t.src)} alt="" loading="lazy" />
              ) : (
                <span className="tpl-flowers" aria-hidden="true">
                  ✿
                </span>
              )}
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
