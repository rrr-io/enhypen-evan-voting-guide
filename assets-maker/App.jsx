import { Suspense, lazy, useEffect, useState } from "react";
import PhotoPosts from "./PhotoPosts";
import XPost from "./XPost";
import YouTubeStory from "./YouTubeStory";

/* Il video porta con sé mediabunny, mezzo megabyte di codec: si carica solo
   quando si apre quella scheda, non all'apertura della pagina. */
const VideoPosts = lazy(() => import("./VideoPosts"));

const TABS = [
  { id: "foto", label: "Post da foto" },
  { id: "video", label: "Post da video" },
  { id: "youtube", label: "Storia da YouTube" },
  { id: "x", label: "Foto da X" },
];

export default function App() {
  const read = () => {
    const h = window.location.hash.replace("#", "");
    return TABS.some((t) => t.id === h) ? h : "foto";
  };
  const [tab, setTab] = useState(read);

  useEffect(() => {
    const onHash = () => setTab(read());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (id) => {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <main className="wrap">
      <header className="top">
        <p className="eyebrow">ENHYPEN ITALIA · STRUMENTI</p>
        <h1>
          Crea
          <br />
          immagini
        </h1>
        <p className="lede">
          Mette foto e video dentro il template della fanbase, e scarica le foto di un post di
          X. Tutto avviene sul tuo telefono: nessuna immagine viene caricata da nessuna parte.
        </p>
      </header>

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`tab ${tab === t.id ? "tab-on" : ""}`}
            onClick={() => go(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "foto" && <PhotoPosts />}
      {tab === "video" && (
        <Suspense fallback={<p className="state">Carico gli strumenti video…</p>}>
          <VideoPosts />
        </Suspense>
      )}
      {tab === "youtube" && <YouTubeStory />}
      {tab === "x" && <XPost />}

      <footer className="credit">coded by rio</footer>
    </main>
  );
}
