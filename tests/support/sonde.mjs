// Le lecteur factice des scénarios de la salle et du calage.


/* LE LECTEUR FACTICE DE LA SONDE DU MÊME INSTANT (178, 179). Une classe,
   comme celui de Twitch ; sa latence suit ce qu'on lui fait. Depuis le premier
   rapport réel (4.24.0.12), il en imite aussi trois traits :
     — une latence de 0 tant qu'il n'a pas joué (2,5 s) ;
     — « charlie » : une latence remise à jour toutes les DEUX secondes
       seulement, et qui dérive de −3 ms par seconde, comme sur le vrai
       Twitch ; « delta », toutes les CINQ (cf. le 181) ;
     — getSyncTime, une horloge en ms, et getPosition, en secondes.
   Et depuis la 4.24.0.15, trois de plus : chaque déplacement CALE la lecture
   (0,15 s, 0,3 s pour « alpha ») ; getSyncTime rend 0 avant de jouer ; le
   lecteur sait RATTRAPER de lui-même, à 1,03, comme au quatrième rapport. */
export const S_LECTEUR_SONDE = () => {
  return `<!doctype html><html><body style="margin:0">
    <video id="v" autoplay muted playsinline style="width:320px;height:180px"></video>
    <button data-a-target="player-mute-unmute-button">son</button>
    <button data-a-target="player-play-pause-button">lecture</button>
    <div id="root"></div>
    <script>
      (() => {
        const ch = new URLSearchParams(location.search).get('channel');
        const v = document.getElementById('v');
        class FauxLecteur {
          constructor() {
            this.L = ({ alpha: 2, bravo: 2.5, echo: 3.6, hotel: 7.7, romeo: 3, sierra: 3.8, tango: 3.8, victor: 1.4, quebec: 4.2, uniform: 4.5,
                        omega: 4.5, psi: 11.5 })[ch] ?? 2.2;
            this.t = Date.now(); this.t0 = this.t;
            this.L0 = this.L; this.B = ({ echo: 3.2, uniform: 3.5, omega: 3.5, psi: 10.5 })[ch] ?? 1.8; this.coupure = null;
            /* LE TAMPON QUI SUIT LA LECTURE (4.24.0.27) : « psi » est 7 s
               derrière « uniform », et ces 7 s sont téléchargées devant elle —
               ce que montre le rapport réel de la 4.24.0.26. Une avance les
               consomme, un recul les rend. Une tuile qui « retombe »
               (__retomber) fait de même. */
            this.suitTampon = ch === 'psi';
            /* LA FAIBLE LATENCE (4.24.0.21) : « india » et « juliett » l'ont, et
               leur lecteur reprend tout recul — à 1,05 ici, 1,03 au
               quatorzième rapport réel, 4,4 s en 146 secondes. « india » la
               laisse retirer ; « juliett » ignore l'ordre, et la garde.
               « kappa » (4.24.0.25) la laisse retirer, et cinq secondes plus
               tard son estimation SAUTE de 4,4 s — la lecture et le son ne
               bougeant pas : aux deux rapports réels faits sous la 4.24.0.22,
               1,64 → 5,97 s quatre secondes après le retrait, 1,51 → 7,51 six
               secondes après. */
            this.ll = ['alpha', 'india', 'juliett', 'kappa'].includes(ch);
            /* LE TAMPON QUI SUIT LA LATENCE (4.24.0.19) : pour « romeo »,
               « sierra » et « tango », ce que la lecture a devant elle bouge
               avec elle — un recul l'allonge, une avance le raccourcit, un
               rattrapage le consomme : 2,5 s, 1,6 et 3,3 au départ, sous des
               latences de 3, 3,8 et 3,8 s — les valeurs du dixième rapport réel,
               et jamais plus de tampon que de latence. « sierra »
               le reçoit PAR SEGMENTS, en dents de scie : une seconde de plus
               deux relevés sur trois — 1,3 puis 2,3 s au dixième rapport réel. */
            // « victor » rattrape aussi ; « whiskey » n'a qu'une seconde de tampon : rien à donner.
            this.K = ({ romeo: 0.5, sierra: 2.2, tango: 0.5, victor: 0.4, whiskey: 1.2 })[ch];
            this.arret = false; this.pos = 0; this.aberrantJusqua = 0;
            /* LA VITESSE DE L'ÉLÉMENT (4.24.0.13, revue en 4.24.0.14) : c'est
               elle qui joue, et la latence la suivrait — mais le vrai lecteur
               la remet à 1 : au troisième rapport réel, 0,95 posé sur l'élément
               n'a été lu par aucun relevé. Le faux la remet à 1 sitôt la tâche
               finie (une microtâche), avec un « ratechange » à chaque changement
               — son élément, nourri d'un MediaStream, n'en émettrait aucun. */
            let vElem = 1;
            const changer = (x) => { this.maj(); vElem = x; v.dispatchEvent(new Event('ratechange')); };
            /* SA vitesse, elle, tient (4.24.0.15) : un rattrapage du lecteur,
               1,03 pendant treize secondes au quatrième rapport réel. */
            this.vPropre = null;
            Object.defineProperty(v, 'playbackRate', { configurable: true, get: () => this.vPropre ?? vElem,
              set: (x) => { changer(Number(x)); if (vElem !== 1) queueMicrotask(() => changer(1)); } });
            this.vElem = () => this.vPropre ?? vElem;
          }
          maj() {
            const n = Date.now(); let dt = (n - this.t) / 1000;
            /* UNE CHUTE DE LECTURE (4.24.0.18) : la lecture CALE, la vidéo
               toujours en lecture — la position s'arrête, la latence monte
               d'autant, sans pause ni saut. Ce que la tuile a perdu au
               neuvième rapport réel, 1,19 s. */
            const k = this.cale;
            const cale = k ? Math.max(0, (Math.min(n, k.t0 + k.D * 1000) - Math.max(this.t, k.t0)) / 1000) : 0;
            this.L += cale;
            dt -= cale;
            this.L += (this.arret ? dt : (1 - this.vElem()) * dt) - (ch === 'charlie' || ch === 'delta' ? 0.003 * dt : 0)
              + (this.glisse || 0) * dt;
            this.pos += this.arret ? 0 : this.vElem() * dt;
            this.t = n;
            /* UN LECTEUR EN FAIBLE LATENCE QUI REPREND LES RECULS (4.24.0.19) :
               « romeo », poussé à plus de 0,3 s au-delà de sa latence, repart
               de lui-même — à 1,05 ici, 1,03 aux dixième et onzième rapports
               réels — jusqu'à elle. */
            const reprend = ch === 'romeo' || ch === 'victor' || ((ch === 'india' || ch === 'juliett') && this.ll);
            if (!this.arret) {
              if (reprend && this.vPropre === null && this.L > this.L0 + 0.3) { this.vPropre = 1.05; v.dispatchEvent(new Event('ratechange')); }
              else if (this.vPropre === 1.05 && (!reprend || this.L <= this.L0 + 0.05)) { this.vPropre = null; v.dispatchEvent(new Event('ratechange')); }
            }
          }
          tamponDevant() {
            if (this.K === undefined) return this.B;
            this.maj();
            return Math.round((this.L - this.K + (ch === 'sierra' && Math.floor(Date.now() / 1000) % 3 ? 1 : 0)) * 1000) / 1000;
          }
          /* LE LEVIER (4.24.0.17, revu en 4.24.0.18) : setLiveSpeedUpRate
             accepté sans effet, comme aux huitième et neuvième rapports réels ;
             setLiveMaxLatency, que le vrai ne sait pas exécuter — et dont
             l'appel a vidé le tampon d'une tuile —, compté : on ne doit plus
             jamais l'appeler. */
          setLiveSpeedUpRate(x) { this.vRattrape = x; }
          setLiveMaxLatency() { this.maxLatAppels = (this.maxLatAppels || 0) + 1; }
          /* Les plages du tampon : douze secondes derrière la lecture, le
             tampon devant. Sous trois formes (4.24.0.18) : des {start, end} ;
             pour « charlie », rangées sous « video » et « audio » ; pour
             « alpha », un objet opaque — aux huitième et neuvième rapports, « forme
             object » sans plus. */
          getBufferedRanges() {
            this.maj();
            const l = [{ start: Math.round(Math.max(0, this.pos - 12) * 1000) / 1000, end: Math.round((this.pos + this.tamponDevant()) * 1000) / 1000 }];
            if (ch === 'charlie') return { video: l, audio: l };
            if (ch === 'alpha') return new (class PlagesIvs { constructor() { this.n = 1; this.debut = l[0].start; } })();
            return l;
          }
          getQualities() { return [{ name: '480p30', height: 480, framerate: 30 }, { name: '720p60', height: 720, framerate: 60 }]; }
          getQuality() { return this.q || null; }
          setQuality(q) { this.q = q; }
          isAutoQualityMode() { return !this.q; }
          setAutoQualityMode() {}
          getLiveLatency() {
            this.maj();
            if (Date.now() - this.t0 < 2500) return 0;
            // En pause, le vrai lecteur FIGE sa latence (second rapport réel).
            if (this.arret) return this.gel;
            /* Après une coupure d'arrivée, l'estimation PLONGE deux secondes —
               vers ce qu'il restait de tampon, plus 1,4 s —, la lecture, elle,
               continuant : 3,7 → 1,6 au troisième rapport réel. */
            const k = this.coupure, fin = k ? k.t0 + k.D * 1000 : 0;
            if (k && Date.now() >= fin && Date.now() < fin + 2000) return Math.round((this.B - k.D + 1.4) * 1000) / 1000;
            // « charlie » : la valeur tenue deux secondes, comme le vrai lecteur ;
            // « delta », cinq.
            if (ch === 'charlie' || ch === 'delta') {
              const tranche = Math.floor(Date.now() / (ch === 'delta' ? 5000 : 2000));
              if (tranche !== this.tranche) { this.tranche = tranche; this.tenue = this.L; }
              return this.tenue;
            }
            return this.L + (Date.now() >= (this.estimeDes ?? Infinity) ? 4.4 : 0) + (this.estime || 0);
          }
          /* L'HEURE DE L'IMAGE JOUÉE, arrondie à la seconde (4.24.0.14) : au
             troisième rapport réel, getSyncTime a perdu ce que la lecture a
             perdu — un recul, un calage —, et ses valeurs finissent par 000. */
          // 0 avant la première image, comme la latence (cinquième rapport réel)
          // — et tant qu'on la fait tarder (__horlogeDes, 4.24.0.17).
          getSyncTime() {
            this.maj();
            return Date.now() - this.t0 < 2500 || Date.now() < (this.horlogeDes || 0) ? 0
              : Math.floor((Date.now() - this.L * 1000) / 1000) * 1000;
          }
          /* LE SEEK LENT (4.24.0.23) : un vrai lecteur ne rend sa nouvelle
             position qu'un instant après seekTo. « __seekLent(ms) » : pendant
             ms après un déplacement, la position lue est encore l'ancienne,
             qui avance. La latence, elle — et le son —, bouge tout de suite. */
          getPosition() {
            this.maj();
            if (this.lent && Date.now() - this.seekT < this.lent) return this.posAvant + (Date.now() - this.seekT) / 1000;
            return this.pos;
          }
          /* Reculer ou avancer dans le tampon : la position bouge, la latence
             d'autant — PLUS UN CALAGE (4.24.0.15), qui dépend du SENS
             (4.24.0.16) : aux rapports réels, 0,056 à 0,22 s pour un recul,
             0,075 à 0,10 pour une avance. Ici 0,15 et 0,08 ; « alpha » cale
             bien plus, 0,3 et 0,25, que l'alignement doive corriger en
             deuxième et troisième passes ; les « duo », 0,05 dans les deux
             sens (4.24.0.17) — le plus petit calage réel —, ce qui laisse
             0,08 s à un recul par le son prévu à 0,13 — entre le seuil du son
             et celui de l'horloge. */
          seekTo(p) {
            this.maj();
            const recul = p < this.pos;
            const cale = ch === 'alpha' ? (recul ? 0.3 : 0.25) : /^duo/.test(ch) ? 0.05 : (recul ? 0.15 : 0.08);
            const d = this.pos - p;
            this.seekT = Date.now(); this.posAvant = this.pos;
            this.pos = p - cale;
            this.L += d + cale;
            if (this.suitTampon) this.B += d + cale;
            // Les déplacements reçus, et ceux reçus pendant une pub (4.24.0.27) : le pont n'en laisse passer aucun.
            this.seeks = (this.seeks || 0) + 1;
            if (document.querySelector('[data-a-target="video-ad-label"]')) this.seeksEnPub = (this.seeksEnPub || 0) + 1;
          }
          getBufferDuration() {
            // Un rechargement : une lecture aberrante du tampon, comme au rapport
            // réel — un peu plus d'une seconde, pour qu'un relevé la voie.
            if (Date.now() < this.aberrantJusqua) return 174.42;
            // Une coupure d'arrivée : le tampon fond d'une seconde par seconde,
            // puis se remplit d'un coup (4.24.0.14).
            const k = this.coupure;
            if (k && Date.now() >= k.t0 && Date.now() < k.t0 + k.D * 1000) {
              return Math.round(Math.max(0.05, this.B - (Date.now() - k.t0) / 1000) * 1000) / 1000;
            }
            return this.tamponDevant();
          }
          isLiveLowLatency() { return this.ll; }
          setLiveLowLatencyEnabled(x) {
            this.maj();
            if (ch !== 'juliett') this.ll = !!x;
            if (ch === 'kappa' && !x && this.estimeDes === undefined) this.estimeDes = Date.now() + 5_000;
          }
          getPlaybackRate() { return this.vPropre ?? 1; }
          /* ACCEPTÉE, SANS EFFET (4.24.0.13) : au second rapport réel, 0,95 posé
             par l'instance n'a changé ni la vitesse lue — ni celle du lecteur ni
             celle de la vidéo — ni la latence. */
          setPlaybackRate() {}
          pause() { this.maj(); this.gel = this.L; this.arret = true; v.pause(); }
          play() { this.maj(); this.arret = false; v.play().catch(() => {}); }
        }
        window.__lecteur = new FauxLecteur();
        // Un saut en avant de la lecture : la position avance, la latence baisse d'autant.
        window.__sauter = (x) => { window.__lecteur.maj(); window.__lecteur.L -= x; window.__lecteur.pos += x; };
        // Une horloge qui tarde : getSyncTime rend 0 ms millisecondes encore (4.24.0.17).
        window.__horlogeDes = (ms) => { window.__lecteur.horlogeDes = Date.now() + ms; };
        window.__seekLent = (ms) => { window.__lecteur.lent = ms; };
        // Une coupure d'arrivée de D secondes (4.24.0.14).
        window.__coupure = (D) => { window.__lecteur.maj(); window.__lecteur.coupure = { t0: Date.now(), D }; };
        // Un rattrapage du lecteur lui-même : la vitesse x, s secondes (4.24.0.15).
        window.__rattraper = (x, s) => {
          const l = window.__lecteur;
          l.maj(); l.vPropre = x; v.dispatchEvent(new Event('ratechange'));
          setTimeout(() => { l.maj(); l.vPropre = null; v.dispatchEvent(new Event('ratechange')); }, s * 1000);
        };
        // Une latence qui glisse de v secondes par seconde, l'horloge et le son avec elle (4.24.0.20).
        window.__glisser = (v) => { window.__lecteur.maj(); window.__lecteur.glisse = v; };
        // Une chute de lecture de D secondes, à partir de maintenant (4.24.0.18).
        window.__caler = (D) => { window.__lecteur.maj(); window.__lecteur.cale = { t0: Date.now(), D }; };
        // Un rechargement : la position repart de zéro, le tampon lu une fois aberrant.
        window.__recharger = () => { window.__lecteur.maj(); window.__lecteur.pos = 0; window.__lecteur.aberrantJusqua = Date.now() + 1200; };
        /* LA TUILE QUI RETOMBE (4.24.0.27) : sa lecture x secondes plus loin du
           direct, d'un coup, la position continuant — et le tampon avec elle,
           ce qui manque déjà téléchargé ; le son aussi, qui suit la latence.
           Le rapport réel de la 4.24.0.26 : 7,6 → 30,7 s, le tampon à 30. */
        /* « b » (4.24.0.35) : le tampon qu'elle a ensuite, s'il n'a pas pris
           tout ce que la lecture a perdu — au rapport réel de la 4.24.0.34, la
           référence retombée de 4,59 s, son tampon de 3,81 seulement. */
        window.__retomber = (x, b) => { const l = window.__lecteur; l.maj(); l.L += x; l.B = b === undefined ? l.B + x : b; l.suitTampon = true; };
        // L'estimation seule qui saute, ni la lecture ni le tampon (cf. « kappa ») : x secondes de plus, lues.
        window.__estimer = (x) => { window.__lecteur.estime = (window.__lecteur.estime || 0) + x; };
        document.getElementById('root').__reactContainer$faux = { stateNode: null, sibling: null,
          child: { stateNode: { setPlayerActive() {}, props: { mediaPlayerInstance: window.__lecteur } },
                   child: null, sibling: null } };
      })();
    </script>
    <script>
      (() => {
        const ch = new URLSearchParams(location.search).get('channel');
        /* LES VOIX (4.24.0.13) : [voix, retard en ms]. Une voix, c'est une
           fréquence et une suite d'amplitudes à elle. « duo1 » et « duo2 »
           sont deux co-streamers qui se parlent : chacun diffuse sa voix, et
           celle de l'autre avec le délai du salon vocal (200 ms) ; « duo2 »
           montre tout 350 ms plus tard. La voix de duo1 passe donc 550 ms plus
           tard sur duo2, celle de duo2 150 ms plus tard : deux pics, à −550 et
           −150, dont le milieu est le vrai décalage, −350. « duo3 » (4.24.0.17)
           passe les deux voix 750 ms après « duo1 » — à −950 et −550, milieu
           −750 : plus loin que ce que le pilote croit du son. */
        /* « foxtrot » (4.24.0.15) n'a rien en commun avec les autres : sa voix
           est la sienne — le quatrième rapport réel, deux streams sans son
           partagé. « golf » et « hotel » passent le son 5,5 s plus tard, au
           bord de ce que l'écoute cherche : « golf » sans que sa latence le
           dise, « hotel » avec (7,7 s, une chaîne en latence normale). */
        /* Face à « duo1 » (4.24.0.18) : « mike » passe sa première voix 300 ms
           plus tard, et rien d'autre — une dominante, près de l'horloge.
           « papa », 1,1 s PLUS TÔT — loin de l'horloge, comme les échos des
           huitième et neuvième rapports réels. « oscar » passe la première
           700 ms plus tôt, la seconde 700 plus tard : à chaque calcul l'une en
           premier pic, l'autre en second — deux composantes de même poids,
           trop loin l'une de l'autre pour une paire : ambigu. */
        /* « romeo », « sierra », « tango », « victor » et « whiskey »
           (4.24.0.19) ont chacun leur voix : rien en commun, l'horloge seule
           — c'est elle qu'on éprouve. */
        /* LA GRAPPE LOIN DE L'HORLOGE (4.24.0.20) — le douzième rapport réel.
           « xray » passe trois sons à la fois : deux voix et le jeu (une
           troisième source, à 880 Hz — deux sinus de même fréquence
           interféreraient). « yankee » les passe 900, 1150 et 1420 ms plus
           tôt : trois composantes, 250 ms l'une de l'autre, la plus proche à
           0,9 s de l'horloge. « zulu » passe la première 300 ms plus tard —
           puis 1,5 s, quand le banc la fait sauter. */
        /* LE QUATORZIÈME RAPPORT RÉEL (4.24.0.21). « quebec » passe les trois
           sons de « xray » 4,47, 4,18 et 3,87 s plus tard — un salon vocal —,
           et sa latence de 4,2 s fait dire 2 s à l'horloge : elle se trompait
           de 4,6 s au rapport. « india » et « juliett » passent les trois sons
           0,6, 0,48 et 0,35 s plus tôt — un salon, en faible latence : avec
           deux voix seulement, une seule s'entendait parfois quatre minutes,
           une source seule, que le calage tient pour un écho ; « uniform », comme
           « xray », avec 3,5 s de tampon — sous 4,5 s de latence : un tampon
           plus long que la latence est écarté, comme au vrai. */
        /* « kappa » (4.24.0.25) passe la voix de « xray » 0,4 s plus tard, et
           rien d'autre : une source seule près de zéro, que trois calculs
           suffisent à juger — c'est l'heure de la mesure qu'on éprouve, en
           faible latence (cf. plus haut). */
        /* « kilo » et « november » (4.24.0.22) passent les trois sons de
           « xray », au même instant : l'une change de source en cours de
           route, l'autre n'a pas d'AudioWorklet (cf. plus bas). « lima »
           (4.24.0.23) les passe 3,2, 3,05 et 2,9 s plus tard : un salon loin
           derrière, la troisième tuile d'une salle où « mike » est déjà
           calée. */
        const VOIX = ({ bravo: [[0, 350]], duo1: [[0, 0], [1, 200]], duo2: [[1, 350], [0, 550]], duo3: [[1, 750], [0, 950]], foxtrot: [[2, 0]],
                        golf: [[0, 5500]], hotel: [[0, 5500]], mike: [[0, 300]], papa: [[0, -1100]], oscar: [[0, -700], [1, 900]],
                        romeo: [[3, 0]], sierra: [[4, 0]], tango: [[5, 0]], victor: [[6, 0]], whiskey: [[7, 0]],
                        xray: [[0, 0], [1, 0], [8, 0, 880]], yankee: [[0, -900], [8, -1150, 880], [1, -1420]], zulu: [[0, 300]],
                        quebec: [[0, 4470], [8, 4180, 880], [1, 3870]], india: [[0, -600], [8, -480, 880], [1, -350]], juliett: [[0, -600], [8, -480, 880], [1, -350]],
                        uniform: [[0, 0], [1, 0], [8, 0, 880]], kilo: [[0, 0], [1, 0], [8, 0, 880]],
                        november: [[0, 0], [1, 0], [8, 0, 880]], lima: [[0, 3200], [8, 3050, 880], [1, 2900]],
                        kappa: [[0, 400]],
                        // 4.24.0.27 : « omega », les trois sons de « xray », au même instant ; « psi », 7 s plus tard.
                        omega: [[0, 0], [1, 0], [8, 0, 880]], psi: [[0, 7000], [1, 7000], [8, 7000, 880]],
                        // 4.24.0.32 : « rho », le son de « foxtrot » au même instant ; « sigma », 600 ms plus tard.
                        rho: [[2, 0]], sigma: [[2, 600]] })[ch] || [[0, 0]];
        const v = document.getElementById('v');
        const c = document.createElement('canvas');
        c.width = 32; c.height = 18;
        c.getContext('2d').fillRect(0, 0, 32, 18);
        const image = c.captureStream(10).getVideoTracks()[0];
        v.srcObject = new MediaStream([image]);
        v.play().catch(() => {});
        document.querySelector('[data-a-target="player-mute-unmute-button"]').addEventListener('click', () => { v.muted = !v.muted; });
        // Le son : 440 Hz (660 pour une seconde voix), une amplitude par
        // tranche de 30 ms de l'HORLOGE, décalée de D. Il n'entre dans la vidéo
        // qu'une fois le contexte lancé — une piste muette retiendrait le
        // chargement de la page.
        /* 30 ms ET PAS 100, des amplitudes de 0,25 à 1 ET PAS DE 0 À 1
           (4.24.0.13). Simulé hors navigateur sur des milliers de tirages :
           avec des tranches de 100 ms et des amplitudes proches de zéro,
           deux voix d'égale force donnent des pics si inégaux que trois
           calculs ne lisent les deux voix qu'une fois sur trois ; ainsi, et
           sur six calculs, 3 999 fois sur 4 000. Le vrai son est plus pauvre
           en attaques : c'est le mécanisme qu'on éprouve ici, pas la
           sensibilité. */
        const TRANCHE = 30;
        const gen = new AudioContext();
        const dest = gen.createMediaStreamDestination();
        // La sortie courante du son : la première, puis celle d'un changement de source (4.24.0.22).
        let sortie = dest;
        const piste = (voix, D, hz = voix ? 660 : 440, poids = 1, fixe = false) => {
          const osc = gen.createOscillator();
          osc.frequency.value = hz;
          const g = gen.createGain();
          g.gain.value = 0;
          osc.connect(g).connect(sortie);
          osc.start();
          return { voix, D, g, poids, prochaine: 0, dec: 0, fixe };
        };
        const pistes = VOIX.map(([voix, D, hz]) => piste(voix, D, hz));
        /* UNE SOURCE DE PLUS, en cours de route (4.24.0.15) : la même voix,
           D ms plus tard, à une autre fréquence — deux sinus de même
           fréquence interféreraient —, et plus forte. Au cinquième rapport
           réel, le son commun avait trois composantes. */
        window.__ajouterVoix = (voix, D, hz, poids) => { pistes.push(piste(voix, D, hz, poids)); };
        /* LE LECTEUR CHANGE DE SOURCE (4.24.0.22) : une nouvelle piste porte
           le son, l'ancienne se TAIT — ce que fait la capture d'un vrai
           lecteur qui recharge son flux sans recharger sa page (mesuré sous
           Chromium, cf. README : une piste de plus, l'ancienne « live » et
           muette). L'élément vidéo reste le même. */
        /* LA CAPTURE D'UN VRAI LECTEUR, IMITÉE (4.24.0.22). Un élément nourri
           par un srcObject ne montre pas ce que fait la capture d'un élément
           nourri par MSE — le cas de Twitch —, mesuré sous Chromium (186) : à
           chaque changement de source, elle GAGNE une piste, et l'ancienne
           reste « live », muette. « kilo » le fait : sa capture rend une copie
           de la piste du son, et en gagne une à chaque __changerSource. Une
           copie : arrêter la capture ne coupe pas le son du lecteur. */
        const captures = [];
        if (ch === 'kilo') {
          v.captureStream = () => {
            const f = new MediaStream([sortie.stream.getAudioTracks()[0].clone()]);
            captures.push(f);
            return f;
          };
        }
        window.__changerSource = () => {
          const d2 = gen.createMediaStreamDestination();
          for (const p of pistes) { p.g.disconnect(sortie); p.g.connect(d2); }
          sortie = d2;
          v.srcObject = new MediaStream([image, d2.stream.getAudioTracks()[0]]);
          v.play().catch(() => {});
          for (const f of captures) f.addTrack(d2.stream.getAudioTracks()[0].clone());
        };
        /* UNE PUB (4.24.0.27), le temps de ms : les trois repères relevés sur
           le vrai Twitch posés dans le lecteur — cachés, comme par un
           bloqueur, si on le dit —, le son du direct coupé, et celui de la pub
           à sa place : une voix à elle (9), décalée de D ms, à l'heure de
           l'horloge et non de la lecture — la même pub, servie à deux tuiles
           à 300 ms d'écart, fait une voix commune à 300 ms. À la fin, les
           repères partent, le direct revient ; « apres » : la lecture
           retombée d'autant derrière le direct (cf. __retomber). */
        let enPubFaux = false;
        window.__pub = (ms, o = {}) => {
          if (enPubFaux) return;
          enPubFaux = true;
          const marques = [['data-a-target', 'video-ad-label'], ['data-a-target', 'video-ad-countdown'],
                           ['data-test-selector', 'ad-banner-default-text']].map(([a, v]) => {
            const e = document.createElement('div');
            e.setAttribute(a, v);
            e.textContent = 'Pub';
            if (o.cachee) e.style.display = 'none';
            document.body.appendChild(e);
            return e;
          });
          const poids = pistes.map((p) => p.poids);
          for (let i = 0; i < pistes.length; i++) window.__taireVoix(i, 0);
          const pub = piste(o.voix ?? 9, o.D ?? 0, 1320, 1, true);
          pistes.push(pub);
          setTimeout(() => {
            for (const e of marques) e.remove();
            window.__taireVoix(pistes.indexOf(pub), 0);
            poids.forEach((w, i) => window.__taireVoix(i, w));
            if (o.apres) window.__retomber(o.apres);
            enPubFaux = false;
          }, ms);
        };
        // Tout le son de la tuile qui saute de ms, la lecture ne bougeant pas (4.24.0.17).
        window.__decalerSon = (ms) => {
          for (const p of pistes) { p.D += ms; p.g.gain.cancelScheduledValues(gen.currentTime); p.prochaine = 0; }
        };
        // Une source qui se TAIT (4.24.0.17) — ou reprend, à son poids — sur-le-champ :
        // ce qui était prévu est annulé, et repris au prochain tour.
        window.__taireVoix = (i, poids = 0) => {
          const p = pistes[i];
          if (!p) return;
          p.poids = poids;
          p.g.gain.cancelScheduledValues(gen.currentTime);
          p.g.gain.setValueAtTime(0, gen.currentTime);
          p.prochaine = 0;
        };
        /* Un hachage ENTIER (4.24.0.13) : k vaut ~1,8·10¹⁰, et k × 2654435761
           dépasse 2⁵³ — le produit flottant perdait sa précision, et deux voix
           ne différaient plus que d'une constante. */
        const hache = (n) => {
          n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
          n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
          return (n ^ (n >>> 16)) >>> 0;
        };
        const amp = (k, voix) => 0.25 + 0.75 * (hache(((k % 1000000007) | 0) + voix * 1000003) % 1000 / 1000);
        /* LE SON SUIT LA TÊTE DE LECTURE (4.24.0.14) : un recul d'une seconde
           le retarde d'une seconde, une avance l'avance, une pause le retient.
           Son retard est donc D + (L − L₀), en ms : ce que la latence VRAIE du
           faux lecteur a pris depuis le début — pas celle qu'il annonce, qui
           plonge pendant une coupure, ni celle que « charlie » tient deux
           secondes. Sans cela, le protocole 3 ne pourrait rien éprouver. */
        const decalage = () => {
          const l = window.__lecteur;
          if (!l) return 0;
          l.maj();
          return Math.round((l.L - l.L0) * 1000);
        };
        /* DES SILENCES À L'HEURE DE L'HORLOGE (4.24.0.32) : __silences([[début,
           fin], …]), en ms d'horloge. Toutes les voix de la tuile se taisent,
           à la milliseconde, et reprennent où elles en sont — posés dans
           chaque tuile, un même silence au même instant partout : ce que fait
           un service audio qui manque son rendez-vous. Posés plus d'une
           demi-seconde à l'avance : les tranches ne sont prévues qu'à 600 ms. */
        let silences = [];
        /* FUSIONNÉS (4.24.0.33) : deux fenêtres qui se chevauchent n'en font
           qu'une. La coupure ne suit que la première qui touche une tranche :
           une courte posée dans une longue rendait le son à sa fin, et la
           longue se trouvait coupée en deux par un éclat de 30 ms. */
        window.__silences = (L) => {
          silences = [];
          for (const [a, b] of [...L].sort((x, y) => x[0] - y[0])) {
            const der = silences[silences.length - 1];
            if (der && a <= der[1]) der[1] = Math.max(der[1], b); else silences.push([a, b]);
          }
        };
        let relie = false;
        const tenir = () => {
          if (gen.state !== 'running') { gen.resume().catch(() => {}); return; }
          if (!relie) {
            relie = true;
            v.srcObject = new MediaStream([image, dest.stream.getAudioTracks()[0]]);
            v.play().catch(() => {});
          }
          const mur = Date.now(), ctx = gen.currentTime;
          const dec = decalage();
          for (const p of pistes) {
            // La tête de lecture a bougé : ce qui était prévu ne vaut plus. Le son d'une pub, lui, ne la suit pas.
            const de = p.fixe ? 0 : dec;
            if (Math.abs(de - p.dec) > 2) { p.g.gain.cancelScheduledValues(ctx); p.prochaine = 0; }
            p.dec = de;
            const D = p.D + de;
            const k0 = Math.floor((mur - D) / TRANCHE);
            for (let k = Math.max(p.prochaine, k0); k < k0 + 20; k++) {
              const t = ctx + ((k * TRANCHE + D) - mur) / 1000;
              if (t > ctx) {
                const v = amp(k, p.voix) * p.poids;
                // Un silence qui tombe dans la tranche : elle est coupée, à l'heure de l'horloge.
                const w0 = k * TRANCHE + D, w1 = w0 + TRANCHE;
                const sil = silences.find(([a, b]) => a < w1 && b > w0);
                p.g.gain.setValueAtTime(sil && sil[0] <= w0 ? 0 : v, t);
                if (sil && sil[0] > w0) p.g.gain.setValueAtTime(0, ctx + (sil[0] - mur) / 1000);
                if (sil && sil[1] < w1) p.g.gain.setValueAtTime(v, ctx + (sil[1] - mur) / 1000);
              }
              p.prochaine = k + 1;
            }
          }
        };
        setInterval(tenir, 200);
      })();
    </script>
    <script>
      // « bravo » : le contexte de l'écoute démarre VRAIMENT suspendu — son
      // horloge arrêtée —, et resume() reste en attente deux secondes et
      // demie, comme avant un geste dans la page. Son horloge audio part donc
      // en retard sur celle d'« alpha » : sans l'ancre, le décalage serait
      // faux d'autant.
      /* « november » (4.24.0.22) : la page refuse le module de l'AudioWorklet
         — ce que ferait une politique de sécurité qui n'admet pas les blobs.
         L'écoute garde alors l'ancien nœud, et le rapport le dit. */
      if (new URLSearchParams(location.search).get('channel') === 'november') {
        AudioWorklet.prototype.addModule = () => Promise.reject(new DOMException('module refusé par la page', 'AbortError'));
      }
      /* L'HORLOGE QUI SAUTE (4.24.0.31) : __perdreTrames(ms) retire ms
         d'échantillons au compte que le module d'enveloppe envoie — ce que
         fait un contexte dont le fil a manqué son rendez-vous : son heure
         audio recule face à l'horloge, et le son, lui, reste à l'heure.
         Mesuré sous Chromium, sur une machine dont le processeur est pris
         par à-coups (cf. README). */
      {
        const NoeudVrai = window.AudioWorkletNode;
        const noeuds = [];
        if (NoeudVrai) {
          const d = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
          window.AudioWorkletNode = class extends NoeudVrai {
            constructor(...a) {
              super(...a);
              const port = this.port, n = { perdues: 0, sr: this.context.sampleRate };
              noeuds.push(n);
              let h0 = null;
              Object.defineProperty(port, 'onmessage', { configurable: true, get: () => h0,
                set: (h) => { h0 = h; d.set.call(port, h ? (m) => h({ data: [m.data[0] - n.perdues, m.data[1]] }) : null); } });
            }
          };
        }
        window.__perdreTrames = (ms) => { for (const n of noeuds) n.perdues += Math.round((ms * n.sr) / 1000); return noeuds.length; };
      }
      if (new URLSearchParams(location.search).get('channel') === 'bravo') {
        const Vrai = window.AudioContext;
        window.AudioContext = class extends Vrai {
          constructor(...a) { super(...a); this.__t0 = Date.now(); this.__suspendu = true; super.suspend(); }
          get state() { return this.__suspendu ? 'suspended' : super.state; }
          resume() {
            if (Date.now() - this.__t0 < 2500) return new Promise(() => {});
            this.__suspendu = false;
            return super.resume();
          }
        };
      }
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;
};
