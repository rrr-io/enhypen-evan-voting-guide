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

/* Menu a tendina, con le grafiche raggruppate per stile (ENHYPEN Blood
   Saga, fiorellini, EVAN…): con tante opzioni i chip non ci stavano più. */
export default function TemplatePicker({ format, value, onChange }) {
  const groups = [];
  for (const t of templatesFor(format)) {
    let g = groups.find((x) => x.name === t.group);
    if (!g) groups.push((g = { name: t.group, items: [] }));
    g.items.push(t);
  }
  return (
    <div className="row">
      <span className="row-label">Grafica</span>
      <div className="tpl-pick">
        <select
          className="select"
          value={value.id}
          aria-label="Grafica"
          onChange={(e) => onChange(e.target.value)}
        >
          {groups.map((g) => (
            <optgroup key={g.name} label={g.name}>
              {g.items.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {value.src && <img className="tpl-thumb" src={assetUrl(value.src)} alt="" />}
      </div>
    </div>
  );
}
