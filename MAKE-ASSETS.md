# make-assets.enhypenitalia.com

Modulo per creare le immagini dei post e delle storie. Sta in questa stessa
repo, nella cartella `assets-maker/`, e riusa il template della fanbase da
`src/lib/cardImage.js`: cornice rossa, fiorellini, logo EN ITALIA, firma.

Niente viene caricato da nessuna parte: le foto restano nel browser di chi
usa la pagina.

## Cosa fa

**Post da foto.** Scegli o trascini N foto, ognuna finisce dentro il template
e ne esce un post. L'area della foto è identica su tutte, quindi i post di una
sequenza sono allineati fra loro. Poi **un solo pulsante salva tutto**.

**Storia da YouTube.** Incolli il link, la miniatura del video entra nella
storia con il bottone play e, se vuoi, il titolo sotto.

## Come si deploya

Terzo profilo, accanto a quelli che c'erano:

```bash
npm run dev:assets      # in locale
npm run build:assets    # produce dist/ per il dominio nuovo
```

In `vite.config.js`, nel modo `assets`, la radice di Vite si sposta su
`assets-maker/` mentre `public/` e `dist/` restano quelle del progetto. I
valori stanno in `.env.assets`.

Il workflow carica **due** siti nello stesso giro: prima costruisce
`build:solo` e lo manda in `/srv/voting-guide/`, poi `build:assets` in
`/srv/make-assets/`. Le due build riusano la stessa `dist/`, per questo sono
in sequenza e non in parallelo.

Sul server, una volta sola:

```bash
mkdir -p /srv/make-assets
```

E nel `Caddyfile`:

```
make-assets.enhypenitalia.com {
    root * /srv/make-assets
    file_server
    encode gzip

    # Le miniature di YouTube, servite dal nostro dominio. Vedi sotto il perché.
    handle_path /yt-thumb/* {
        rewrite * /vi{uri}
        reverse_proxy https://i.ytimg.com {
            header_up Host i.ytimg.com
        }
    }
}
```

poi `docker exec caddy caddy reload --config /etc/caddy/Caddyfile`.
Il DNS non si tocca, ci pensa il wildcard.

## Perché serve quel proxy

I server delle miniature di YouTube non mandano l'intestazione
`Access-Control-Allow-Origin`. Un'immagine caricata da un altro dominio senza
quella intestazione **contamina** il canvas, e da un canvas contaminato il
browser vieta `toBlob`. Il risultato sarebbe il peggiore possibile: la
miniatura si vede nell'anteprima ma non si riesce a salvarla.

Passando da `/yt-thumb/...` l'immagine arriva dal nostro stesso dominio e il
problema non si pone. Senza quel blocco nel Caddyfile la pagina funziona
lo stesso, ma la storia da YouTube no: lo dice con un avviso e ti chiede di
trascinare la miniatura salvata a mano.

Se il blocco c'è, verifica così:

```bash
curl -I https://make-assets.enhypenitalia.com/yt-thumb/dQw4w9WgXcQ/maxresdefault.jpg
```

Deve rispondere `200` con `content-type: image/jpeg`.

## Sulla risoluzione

- Il template è disegnato su canvas, quindi si ridimensiona senza perdere
  nulla. Il selettore **1080 / 1440 px** cambia la risoluzione d'uscita: 1440
  è il massimo che Instagram usa davvero per il feed, oltre si occupa spazio
  per niente.
- **La sorgente non viene mai ingrandita.** Se una foto è più piccola
  dell'area in cui deve stare, sotto l'anteprima compare di quanto verrebbe
  gonfiata, invece di farlo di nascosto.
- La miniatura di YouTube è 1280×720: l'area del template è 888 px a 1080 e
  1184 px a 1440, quindi resta sempre una riduzione, mai un ingrandimento.
- **A tutto schermo** conserva più pixel di **con cornice**, perché la foto non
  viene rimpicciolita per far posto ai margini. Se la definizione conta più
  della cornice, è quella l'opzione.
- I file escono in JPEG al 95%: indistinguibile dal PNG, un quinto del peso, e
  comunque Instagram ricomprime tutto in caricamento.

## Sul salvataggio in galleria

Nessun browser dà a un sito accesso diretto al rullino: non è una scorciatoia
che ci siamo persi, non esiste. La via buona è il foglio di condivisione, e su
telefono fa esattamente quello che serve:

- **iPhone** → "Salva N immagini", finiscono in Foto tutte insieme.
- **Android** → stesso foglio, Foto o File.
- **Computer** → il foglio non c'è, quindi arriva uno ZIP. È scritto a mano in
  `lib/save.js`, senza compressione e senza librerie, perché i JPEG sono già
  compressi.

## Da decidere

I **video** non ci sono ancora. Comporli dentro il template nel browser
significa ricodificarli: con WebCodecs ad alto bitrate la perdita non si
distingue, e comunque Instagram ricomprime più di noi, ma restano due cose
vere — la cornice rimpicciolisce il video (succede anche montandolo a mano), e
l'HDR dell'iPhone diventa SDR. Il motore di composizione è già pronto per
riceverli, manca solo la decisione su come.
