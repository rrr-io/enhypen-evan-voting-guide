import { useEffect, useRef, useState } from "react";
import PhotoPosts from "./PhotoPosts";
import YouTubeStory from "./YouTubeStory";

const TABS = [
  { id: "foto", label: "Post da foto" },
  { id: "youtube", label: "Storia da YouTube" },
];

export default function App() {
  const [tab, setTab] = useState(() =>
    window.location.hash.replace("#", "") === "youtube" ? "youtube" : "foto"
  );

  useEffect(() => {
    const onHash = () =>
      setTab(window.location.hash.replace("#", "") === "youtube" ? "youtube" : "foto");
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
          Mette foto e miniature YouTube dentro il template della fanbase. Tutto avviene sul tuo
          telefono: nessuna immagine viene caricata da nessuna parte.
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

      {tab === "foto" ? <PhotoPosts /> : <YouTubeStory />}

      <footer className="credit">coded by rio</footer>
    </main>
  );
}
