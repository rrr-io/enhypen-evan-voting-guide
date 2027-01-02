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
storia con, se vuoi, il titolo sotto. C'è anche **Scarica solo la miniatura**,
che salva il JPEG di YouTube così com'è: stessi byte, nessuna ricodifica.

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

    # Elenco delle foto di un post di X: due servizi, uno di riserva all'altro
    handle_path /x-fx/* {
        reverse_proxy https://api.fxtwitter.com {
            header_up Host api.fxtwitter.com
        }
    }

    handle_path /x-vx/* {
        reverse_proxy https://api.vxtwitter.com {
            header_up Host api.vxtwitter.com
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

I `handle_path` tolgono il prefisso prima di inoltrare, quindi `/x-fx/status/…`
arriva a FxTwitter come `/status/…`. Caddy valuta i
`handle_path` prima del `file_server`, quindi tutto il resto continua a essere
servito come file normali.

Le verifiche, una per proxy (dal browser del telefono vanno bene uguale):

```bash
curl -sI https://make-assets.enhypenitalia.com/yt-thumb/dQw4w9WgXcQ/maxresdefault.jpg | head -2
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' https://make-assets.enhypenitalia.com/x-fx/status/<id>
curl -s -o /dev/null -w '%{http_code} %{content_type}\n' https://make-assets.enhypenitalia.com/x-vx/Twitter/status/<id>
curl -sI "https://make-assets.enhypenitalia.com/x-media/media/<chiave>?format=jpg&name=orig" | head -2
```

La prima e l'ultima devono dare `image/jpeg`, le due in mezzo `application/json`.
Se danno `text/html`, sta rispondendo il sito: i blocchi non sono attivi.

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

## Foto da X: da dove arrivano

L'elenco delle foto di un post veniva da `cdn.syndication.twimg.com`,
l'endpoint del widget di embed di X. A metà dicembre 2026 ha cominciato a
rispondere `{"error":"Forbidden."}` a tutti: provato dal server e dal telefono,
su post di account diversi, con e senza i parametri del widget ufficiale.
Non era una cosa nostra da aggiustare.

Ora l'elenco viene da due servizi pubblici nati per fare le anteprime dei post
di X su Discord e Telegram:

1. **FxTwitter** — `api.fxtwitter.com`
2. **VxTwitter** — `api.vxtwitter.com`, di riserva se il primo non risponde

Ognuno si prova prima direttamente dal telefono e, se il browser lo blocca,
passando dal nostro dominio (`/x-fx`, `/x-vx`). La pagina non dipende dalla
forma esatta delle loro risposte: cerca gli indirizzi `pbs.twimg.com/media/…`
ovunque stiano nel JSON, così regge tutti e due e un loro cambio di formato.
Le copertine dei video stanno sotto altri percorsi e restano fuori.

Sono terze parti: vedono l'id del post e nient'altro. Possono smettere di
funzionare anche loro, per questo sono due.

**Le foto vere arrivano sempre da `pbs.twimg.com`**, il server di X, tramite
`/x-media`: risoluzione originale come prima. Cambia solo da dove prendiamo
l'elenco.

Il vecchio blocco `/x-post` nel Caddyfile non serve più e si può togliere.

### Se non trova il post

| Messaggio | Cosa vuol dire |
|---|---|
| «post non trovato…» | almeno un servizio ha risposto che il post non c'è: cancellato, protetto o privato |
| «nessuna fonte ha risposto (… non raggiungibile …)» ovunque | mancano i blocchi `/x-fx` e `/x-vx` nel Caddyfile, e il browser blocca la chiamata diretta |
| «nessuna fonte ha risposto (… 500 …)» | i servizi rifiutano in questo momento |

Il messaggio elenca ogni strada provata e com'è andata, quindi si legge da lì.

Due limiti: funziona solo sui **post pubblici**, e prende solo le **foto**.
Le foto restano di chi le ha scattate: la pagina serve a ripubblicarle dando
credito, non a toglierlo.

## Le grafiche

Ogni scheda ha il menu a tendina **Grafica**, con le opzioni raggruppate per
stile. Di base si parte dalle grafiche Blood Saga; le altre sono opzioni.

| Stile | Post 4:5 | Storia 9:16 |
| --- | --- | --- |
| ENHYPEN · Blood Saga | Onda crema (predefinita), Onda, Biglietto | News (predefinita), Info, Update, Promo, Biglietto |
| ENHYPEN · Fiorellini | Fiorellini | Fiorellini |
| EVAN · Death of Me | Death of Me | Death of Me |

Le grafiche sono PNG in `public/templates/`. Le Blood Saga sono a 2160 px di
larghezza, il doppio di 1080, quindi anche a 1440 px vengono solo ridotte.
Onda crema e quelle EVAN sono a 1080 px: a 1440 lo sfondo viene ingrandito e si ammorbidisce
un po' (le foto no). Con una versione a 2160 px basta sostituire il file e
aggiornare `w`, `h` e `media` in `templates.js`.
Logo, onda e scritte sono già nel disegno;
foto e video vanno nella zona libera (tra il logo e le scritte in basso, o
dentro il biglietto). La scritta sopra c'è solo con i fiorellini, perché le
altre grafiche hanno già le loro.

Le tre modalità di **Cornice** valgono per tutte le grafiche, e dentro la
zona libera si comportano come con i fiorellini:

- *Cornice adattiva* (predefinita): larga quanto la card meno un piccolo bordo
  ai lati (48 px su 1080), alta quanto la foto o il video, centrata. Non taglia mai; se la foto è troppo alta si stringe.
- *Cornice fissa*: stesso riquadro su tutte le card, con 96 px di margine ai
  lati (su 1080) e angoli arrotondati.
- *A tutto schermo*: tutta la zona libera, da bordo a bordo.

**Aggiungere una grafica.** Il file va in `public/templates/` con un nome
senza spazi né accenti, poi una riga in `assets-maker/lib/templates.js` con
la misura del file, la zona libera (`media: [x1, y1, x2, y2]` in pixel del
file) e il `group`, cioè lo stile sotto cui compare nel menu. La prima grafica
della lista di un formato è quella predefinita.

I due file *Logo A3* del pacchetto non sono sfondi da card, quindi non sono
nella lista.

## Sulla risoluzione

- Il template è disegnato su canvas, quindi si ridimensiona senza perdere
  nulla. Il selettore **1080 / 1440 px** cambia la risoluzione d'uscita: 1440
  è il massimo che Instagram usa davvero per il feed, oltre si occupa spazio
  per niente.
- **La sorgente non viene mai ingrandita.** Se una foto è più piccola
  dell'area in cui deve stare, sotto l'anteprima compare di quanto verrebbe
  gonfiata, invece di farlo di nascosto.
- La miniatura di YouTube è 1280×720: l'area dei fiorellini è 888 px a 1080 e
  1184 px a 1440, quindi resta sempre una riduzione. Con le grafiche Blood
  Saga l'area è larga 1080 o 1440 px: a 1440 la miniatura resta a 1280 px,
  centrata, e non viene ingrandita.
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
