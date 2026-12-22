import { useEffect, useState } from "react";
import { postId, loadPost, mediaUrl, fetchPhoto } from "./lib/xpost";
import SaveButton from "./SaveButton";

/* Incolli il link di un post di X ed esce l'elenco delle sue foto, alla
   risoluzione originale, da salvare tutte insieme in galleria. */

export default function XPost() {
  const [url, setUrl] = useState("");
  const [post, setPost] = useState(null);
  const [chosen, setChosen] = useState(() => new Set());
  const [state, setState] = useState("vuoto"); // vuoto | cerco | pronto | fallito
  const [error, setError] = useState("");

  const id = postId(url);

  useEffect(() => {
    if (!id) {
      setPost(null);
      setError("");
      setState(url.trim() ? "fallito" : "vuoto");
      return;
    }
    let alive = true;
    setState("cerco");
    setError("");
    loadPost(id)
      .then((p) => {
        if (!alive) return;
        setPost(p);
        setChosen(new Set(p.photos.map((_, i) => i)));
        setState("pronto");
      })
      .catch((err) => {
        if (!alive) return;
        setPost(null);
        setError(err.message);
        setState("fallito");
      });
    return () => {
      alive = false;
    };
  }, [id, url]);

  const toggle = (i) =>
    setChosen((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });

  const picked = post ? post.photos.filter((_, i) => chosen.has(i)) : [];

  /* Prepara i file; ad aprire il foglio di condivisione pensa SaveButton,
     che lo fa nel gesto successivo. */
  const prepare = async () => {
    const files = [];
    for (const [n, photo] of picked.entries()) {
      files.push(
        await fetchPhoto(photo, `x-${post.handle || post.id}-${String(n + 1).padStart(2, "0")}`)
      );
    }
    return files;
  };

  return (
    <section className="panel">
      <div className="controls">
        <Row label="Link del post">
          <input
            className="text"
            type="url"
            inputMode="url"
            value={url}
            placeholder="https://x.com/…/status/…"
            onChange={(e) => setUrl(e.target.value)}
          />
        </Row>
      </div>

      <p className="state">
        {state === "cerco" && "Cerco il post…"}
        {state === "pronto" &&
          post &&
          (post.photos.length === 0
            ? "Questo post non ha foto. Se ha un video, X non lo espone qui."
            : `${post.author ? post.author + " · " : ""}${post.photos.length} foto · tocca per escluderne qualcuna`)}
        {state === "fallito" &&
          (id ? error : url.trim() ? "Questo link non sembra un post di X." : "")}
      </p>

      {state === "fallito" && error.startsWith("nessuna fonte") && (
        <p className="note">
          Né FxTwitter né VxTwitter hanno risposto, né dal telefono né passando dal sito. Se dice
          «non raggiungibile» per tutte le strade, mancano i blocchi <code>/x-fx</code> e{" "}
          <code>/x-vx</code> nel Caddyfile (stanno in MAKE-ASSETS.md); se dice un numero, sono i
          servizi a rifiutare in questo momento.
        </p>
      )}

      {post?.text && state === "pronto" && <p className="quote">{post.text}</p>}

      {post && post.photos.length > 0 && (
        <>
          <div className="grid">
            {post.photos.map((photo, i) => (
              <figure
                key={photo.url}
                className={`card shot ${chosen.has(i) ? "" : "shot-off"}`}
                onClick={() => toggle(i)}
                role="checkbox"
                aria-checked={chosen.has(i)}
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(i)}
              >
                <img src={mediaUrl(photo.url, { orig: false })} alt="" loading="lazy" />
                <span className="tick">{chosen.has(i) ? "✓" : ""}</span>
                {photo.width > 0 && (
                  <figcaption className="shot-size">
                    {photo.width}×{photo.height}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>

          <SaveButton
            prepare={prepare}
            resetKey={`${post.id}:${[...chosen].sort().join(",")}`}
            disabled={picked.length === 0}
            count={picked.length}
            idleLabel={`Prepara ${picked.length} ${picked.length === 1 ? "foto" : "foto"}`}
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
