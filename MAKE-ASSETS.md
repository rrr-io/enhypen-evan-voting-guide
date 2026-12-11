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

**Post da video.** Un video dentro il template, con la cornice che si adatta
a lui invece del contrario. Esce un MP4 pronto da caricare.

**Storia da YouTube.** Incolli il link, la miniatura del video entra nella
storia con, se vuoi, il titolo sotto.

**Foto da X.** Incolli il link di un post e scarichi le sue foto alla
risoluzione originale, tutte insieme in galleria. Si possono escludere quelle
che non servono toccandole.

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

E nel `Caddyfile`, il blocco completo del dominio. **I tre `handle_path` non
sono facoltativi**: senza di loro la pagina si apre e naviga, ma la storia da
YouTube e le foto da X non funzionano, perché quei file arrivano da domini che
non ci lasciano leggerli (il perché è più sotto).

```
make-assets.enhypenitalia.com {
    root * /srv/make-assets
    encode gzip

    # Miniature di YouTube
    handle_path /yt-thumb/* {
        rewrite * /vi{uri}
        reverse_proxy https://i.ytimg.com {
            header_up Host i.ytimg.com
        }
    }

    # Elenco delle foto di un post di X
    handle_path /x-post/* {
        reverse_proxy https://cdn.syndication.twimg.com {
            header_up Host cdn.syndication.twimg.com
        }
    }

    # Le immagini vere dei post di X
    handle_path /x-media/* {
        reverse_proxy https://pbs.twimg.com {
            header_up Host pbs.twimg.com
        }
    }

    file_server
}
```

poi `docker exec caddy caddy reload --config /etc/caddy/Caddyfile`.
Il DNS non si tocca, ci pensa il wildcard.

I `handle_path` tolgono il prefisso prima di inoltrare, quindi `/x-post/
tweet-result?id=…` arriva a X come `/tweet-result?id=…`. Caddy valuta i
`handle_path` prima del `file_server`, quindi tutto il resto continua a essere
servito come file normali.

Le tre verifiche, una per proxy:

```bash
curl -sI https://make-assets.enhypenitalia.com/yt-thumb/dQw4w9WgXcQ/maxresdefault.jpg | head -2
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' \
  "https://make-assets.enhypenitalia.com/x-post/tweet-result?id=<id>&token=x&lang=it"
curl -sI "https://make-assets.enhypenitalia.com/x-media/media/<chiave>?format=jpg&name=orig" | head -2
```

Le prime due devono dare `image/jpeg` e `application/json`. Se danno
`text/html`, sta rispondendo il sito: i blocchi non sono attivi.

## Il proxy per YouTube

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

## Il proxy per X

Stesso motivo del proxy di YouTube, moltiplicato per due. Per le foto di un
post servono due cose dai server di X, e nessuna delle due è prendibile
direttamente dal browser:

- l'elenco delle foto, che dà `cdn.syndication.twimg.com` — l'endpoint usato
  dal widget di embed ufficiale;
- i byte delle immagini da `pbs.twimg.com`, che vanno letti con `fetch` per
  poterli mettere nel foglio di condivisione.

Nessuno dei due manda `Access-Control-Allow-Origin`, quindi passano dal nostro
dominio. Nel blocco del Caddyfile, accanto a quello di `/yt-thumb`:

```
    handle_path /x-post/* {
        reverse_proxy https://cdn.syndication.twimg.com {
            header_up Host cdn.syndication.twimg.com
        }
    }

    handle_path /x-media/* {
        reverse_proxy https://pbs.twimg.com {
            header_up Host pbs.twimg.com
        }
    }
```

Il gettone che l'endpoint di sindacazione richiede lo calcola la pagina da sé,
partendo dall'id del post: nel Caddyfile non c'è niente da riscrivere, basta
inoltrare.

Verifica con un post pubblico vero:

```bash
curl -s "https://make-assets.enhypenitalia.com/x-post/tweet-result?id=<id>&token=<t>&lang=it" | head -c 200
```

Deve tornare JSON. Se torna HTML o 404, l'inoltro non sta funzionando; la
scheda in quel caso lo dice invece di restare in attesa.

### Se dice che non trova il post

I due casi si somigliano da fuori ma vogliono cose opposte, e la scheda ora li
distingue scritto:

| Messaggio | Cosa vuol dire |
|---|---|
| «il proxy /x-post non sta inoltrando (404 dal sito, non da X)» | i blocchi `handle_path` non ci sono o non sono attivi: è il `file_server` a rispondere |
| «post non trovato su X: cancellato, protetto…» | i blocchi funzionano, è il post che X non dà |

Il comando che decide, con un post pubblico qualsiasi:

```bash
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' \
  "https://make-assets.enhypenitalia.com/x-post/tweet-result?id=<id>&token=x&lang=it"
```

`application/json` vuol dire che l'inoltro funziona, qualunque sia il codice.
`text/html` vuol dire che sta rispondendo il sito e i blocchi non ci sono.

Due limiti che restano: funziona solo sui **post pubblici** (uno protetto o
cancellato dà "post non trovato"), e prende **solo le foto** — i video dei
post X non li espone. Le foto restano di chi le ha scattate: la pagina serve a
ripubblicarle dando credito, non a toglierlo.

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
che ci siamo persi, non esiste. La via è il foglio di condivisione, e su
telefono fa esattamente quello che serve — su iPhone «Salva N immagini» le
mette in Foto tutte insieme, su Android lo stesso tramite Foto.

**Il salvataggio è in due tempi, e non è un vezzo.** `navigator.share` va
chiamato dentro il gesto dell'utente: se prima si fa altro — comporre le card,
scaricare le foto da X — il browser considera il gesto scaduto e rifiuta di
aprire il foglio. Quindi il primo tocco prepara i file e il secondo apre il
foglio, senza niente in mezzo. Sta tutto in `SaveButton.jsx`, uguale per le
quattro schede; quando i file sono già pronti, come il video appena composto,
la prima fase si salta e basta un tocco.

Questo era il bug che faceva arrivare uno ZIP sul telefono: la condivisione
veniva rifiutata dopo gli `await` e il codice ripiegava sull'archivio.

Sul computer, dove il foglio di condivisione non c'è, i file si scaricano uno
per uno con una pausa in mezzo — i browser bloccano i download a raffica.
Niente ZIP da nessuna parte.

## Sui video

Il video viene decodificato fotogramma per fotogramma, composto sul canvas
insieme al template e ricodificato in MP4/H.264. Tutto con WebCodecs, quindi
lavora il codificatore del sistema: è più veloce del tempo reale e non perde
fotogrammi come farebbe una registrazione dal vivo. La libreria è
[mediabunny](https://mediabunny.dev), che fa da lettore, decodificatore,
codificatore e muxer: è l'unica dipendenza aggiunta al progetto, e sta solo in
questo modulo.

Cosa fa per non rovinare il video:

- **La misura d'uscita la detta il video, non il template.** Un 1080×1920 esce
  1080×1920 con la cornice adattata intorno. La riga di stato dice sempre
  quanto occupa davvero il video e se viene ridotto: un verticale sta al 98%,
  cioè alla sua misura.
- **Bitrate 12 Mbps** a 1080×1920, in proporzione per le altre misure.
  Instagram ricomprime comunque intorno ai 3,5–5 Mbps, quindi questo passaggio
  sparisce dentro il suo.
- **L'audio non viene ricodificato**: i pacchetti vengono copiati di peso. Ho
  verificato confrontando i campioni decodificati prima e dopo, sono identici
  byte per byte.
- **Lo sfondo si dipinge una volta sola**, in due strati che poi si incollano
  su ogni fotogramma: disegnare i fiorellini mille volte sarebbe tempo buttato.

Quello che resta vero comunque: un **16:9 dentro una storia 9:16** si riduce al
55%, perché una storia è larga 1080 e il video ne aveva 1920. Non è la
ricodifica, è la geometria: succede uguale montandolo a mano. Mettere la
larghezza massima a 1440 lo porta al 74%. E l'**HDR dell'iPhone** diventa SDR,
quindi le riprese molto luminose perdono un po' di brillantezza.

Serve un browser con WebCodecs: Chrome ed Edge da anni, Safari dalla 26. Su un
iPhone aggiornato funziona.

## La cornice adattiva

In fondo c'è solo la firma ENHYPEN ITALIA. Il `drawFooter` condiviso con il
sito stampa sopra anche l'indirizzo del dominio: su un post da condividere non
serve, quindi questo modulo ha una firma sua e lascia intatto quello usato
dalle card della guida voting.


Tre modi, per foto e video:

- **Cornice adattiva** (predefinito) — il media prende tutta la larghezza utile
  e la cornice si sistema in quel che resta. Se avanza spazio, logo e firma
  stanno nelle fasce sopra e sotto, con i fiorellini; se non avanza, il media
  arriva al bordo rosso e logo e firma gli finiscono sopra con un velo. In
  nessuno dei due casi il media viene rimpicciolito per fare posto ai margini.
- **Cornice fissa** — il riquadro è sempre lo stesso, identico su tutte le
  card. Serve quando i post di una sequenza devono essere allineati fra loro.
- **A tutto schermo** — il media riempie tutto fino al bordo, tagliando quel
  che avanza.

## Peso della pagina

Il modulo si apre con 170 kB (56 kB compressi). I mezzo megabyte di mediabunny
arrivano solo quando si apre la scheda dei video. La guida di voting non è
toccata: resta la build che era, mediabunny non ci entra.
