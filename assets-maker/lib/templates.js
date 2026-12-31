/* Le grafiche tra cui si sceglie, per formato.

   Due famiglie:
     - le grafiche Blood Saga, file PNG fatti a mano (public/templates/). Sono
       sfondi pieni: il media si appoggia sopra, nella zona libera tra il logo
       e l'onda, o dentro il biglietto. Quella zona è misurata sui pixel delle
       grafiche, in coordinate del file originale (2160 di larghezza).
     - i fiorellini, il template disegnato su canvas che c'era prima: resta
       selezionabile, ed è l'unico con la cornice adattiva.

   L'ordine conta: il primo di ogni formato è quello predefinito. Per
   aggiungere una grafica nuova basta un file in public/templates/ e una riga
   qui, misurando la sua zona libera. */

export const FIORELLINI = "fiorellini";

export const TEMPLATES = [
  // --- post 4:5 ---
  {
    id: "post-onda",
    label: "Onda",
    format: "post",
    src: "templates/post-onda.png",
    w: 2160,
    h: 2700,
    media: [0, 380, 2160, 2387],
    bg: "#0B0709",
    ink: "#FFFFFF",
  },
  {
    id: "post-biglietto",
    label: "Biglietto",
    format: "post",
    src: "templates/post-biglietto.png",
    w: 2160,
    h: 2700,
    media: [140, 370, 2020, 2296],
    bg: "#EEEAE4",
    ink: "#141414",
    radius: 18,
  },
  { id: FIORELLINI, label: "Fiorellini", format: "post" },

  // --- storia 9:16 ---
  {
    id: "storia-news",
    label: "News",
    format: "story",
    src: "templates/storia-news.png",
    w: 2160,
    h: 3840,
    media: [0, 420, 2160, 3337],
    bg: "#0B0709",
    ink: "#FFFFFF",
  },
  {
    id: "storia-info",
    label: "Info",
    format: "story",
    src: "templates/storia-info.png",
    w: 2160,
    h: 3840,
    media: [0, 420, 2160, 3337],
    bg: "#0B0709",
    ink: "#FFFFFF",
  },
  {
    id: "storia-update",
    label: "Update",
    format: "story",
    src: "templates/storia-update.png",
    w: 2160,
    h: 3840,
    media: [0, 420, 2160, 3337],
    bg: "#0B0709",
    ink: "#FFFFFF",
  },
  {
    id: "storia-promo",
    label: "Promo",
    format: "story",
    src: "templates/storia-promo.png",
    w: 2160,
    h: 3840,
    media: [0, 420, 2160, 3337],
    bg: "#0B0709",
    ink: "#FFFFFF",
  },
  {
    id: "storia-biglietto",
    label: "Biglietto",
    format: "story",
    src: "templates/storia-biglietto.png",
    w: 2160,
    h: 3840,
    media: [140, 370, 2020, 3436],
    bg: "#EEEAE4",
    ink: "#141414",
    radius: 18,
  },
  { id: FIORELLINI, label: "Fiorellini", format: "story" },
];

export const templatesFor = (format) => TEMPLATES.filter((t) => t.format === format);

export const defaultTemplate = (format) => templatesFor(format)[0].id;

export function getTemplate(format, id) {
  const list = templatesFor(format);
  return list.find((t) => t.id === id) || list[0];
}

export const isRaster = (t) => Boolean(t && t.src);
