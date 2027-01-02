/* Le grafiche tra cui si sceglie, per formato.

   Due famiglie:
     - le grafiche Blood Saga, file PNG fatti a mano (public/templates/). Sono
       sfondi pieni: il media si appoggia sopra, nella zona libera tra il logo
       e l'onda, o dentro il biglietto. Quella zona è misurata sui pixel delle
       grafiche, in coordinate del file originale (2160 di larghezza).
     - i fiorellini, il template disegnato su canvas che c'era prima: resta
       selezionabile, ed è l'unico con la cornice adattiva.
     - le grafiche EVAN (Death of Me), PNG come quelle Blood Saga ma a 1080 px.

   `group` è l'intestazione sotto cui compare nel menu a tendina.

   L'ordine conta: il primo di ogni formato è quello predefinito. Per
   aggiungere una grafica nuova basta un file in public/templates/ e una riga
   qui, misurando la sua zona libera. */

export const FIORELLINI = "fiorellini";

export const TEMPLATES = [
  // --- post 4:5 ---
  {
    id: "post-onda-crema",
    label: "Onda crema",
    group: "ENHYPEN · Blood Saga",
    format: "post",
    src: "templates/post-onda-crema.png",
    w: 1080,
    h: 1350,
    media: [0, 200, 1080, 1195],
    bg: "#EEEAE4",
    ink: "#141414",
  },
  {
    id: "post-onda",
    label: "Onda",
    group: "ENHYPEN · Blood Saga",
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
    group: "ENHYPEN · Blood Saga",
    format: "post",
    src: "templates/post-biglietto.png",
    w: 2160,
    h: 2700,
    media: [140, 370, 2020, 2296],
    bg: "#EEEAE4",
    ink: "#141414",
    radius: 18,
  },
  { id: FIORELLINI, label: "Fiorellini", group: "ENHYPEN · Fiorellini", format: "post" },
  {
    id: "evan-post",
    label: "Death of Me",
    group: "EVAN · Death of Me",
    format: "post",
    src: "templates/evan-post.png",
    w: 1080,
    h: 1350,
    media: [60, 245, 1020, 1150],
    bg: "#FFFFFF",
    ink: "#5E6066",
    radius: 10,
  },

  // --- storia 9:16 ---
  {
    id: "storia-news",
    label: "News",
    group: "ENHYPEN · Blood Saga",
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
    group: "ENHYPEN · Blood Saga",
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
    group: "ENHYPEN · Blood Saga",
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
    group: "ENHYPEN · Blood Saga",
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
    group: "ENHYPEN · Blood Saga",
    format: "story",
    src: "templates/storia-biglietto.png",
    w: 2160,
    h: 3840,
    media: [140, 370, 2020, 3436],
    bg: "#EEEAE4",
    ink: "#141414",
    radius: 18,
  },
  { id: FIORELLINI, label: "Fiorellini", group: "ENHYPEN · Fiorellini", format: "story" },
  {
    id: "evan-storia",
    label: "Death of Me",
    group: "EVAN · Death of Me",
    format: "story",
    src: "templates/evan-storia.png",
    w: 1080,
    h: 1920,
    media: [100, 300, 980, 1670],
    bg: "#D2E8F7",
    ink: "#4F5560",
    radius: 12,
  },
];

export const templatesFor = (format) => TEMPLATES.filter((t) => t.format === format);

export const defaultTemplate = (format) => templatesFor(format)[0].id;

export function getTemplate(format, id) {
  const list = templatesFor(format);
  return list.find((t) => t.id === id) || list[0];
}

export const isRaster = (t) => Boolean(t && t.src);
