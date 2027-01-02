/* Fichier compilé par `npm run archives` depuis archives/ : ne pas le modifier à la main. */
(function() {
	// archives/repere/lib/youtube/errors.ts
	var YoutubeError = class extends Error {
		kind;
		constructor(kind, message) {
			super(message);
			this.kind = kind;
			this.name = "YoutubeError";
		}
	};
	// archives/repere/lib/youtube/innertube.ts
	/**
	* Appels internes de la page YouTube.
	*
	* À n'utiliser que depuis le script injecté : les mêmes appels partis du
	* service worker sont refusés (403), car ils ne viennent pas de youtube.com.
	* Aucun cookie n'est envoyé : rien ne relie ces lectures au compte.
	*/
	var version;
	function clientVersion() {
		if (version) return version;
		for (const script of document.scripts) {
			const found = script.textContent?.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
			if (found) return version = found[1];
		}
		throw new YoutubeError("format", "Version du client YouTube introuvable");
	}
	async function innertube(endpoint, body, lang, signal) {
		const client = {
			clientName: "WEB",
			clientVersion: clientVersion(),
			hl: lang
		};
		let response;
		try {
			response = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
				method: "POST",
				credentials: "omit",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					context: { client },
					...body
				}),
				signal
			});
		} catch (e) {
			if (signal?.aborted) throw e;
			throw new YoutubeError("offline", "YouTube est injoignable");
		}
		if (response.status === 429 || response.status === 403) throw new YoutubeError("blocked", `YouTube a répondu ${response.status}`);
		if (response.status === 404) throw new YoutubeError("missing", "Introuvable sur YouTube");
		if (!response.ok) throw new YoutubeError("retry", `YouTube a répondu ${response.status}`);
		try {
			return await response.json();
		} catch {
			if (signal?.aborted) throw signal.reason;
			throw new YoutubeError("format", "Réponse de YouTube illisible");
		}
	}
	// archives/repere/lib/youtube/dates.ts
	var DAY = 864e5;
	var UNITS = [
		[/^second/, DAY / 86400],
		[/^minute/, DAY / 1440],
		[/^(heure|hour)/, DAY / 24],
		[/^(jour|day)/, DAY],
		[/^(semaine|week)/, 7 * DAY],
		[/^(mois|month)/, 30.44 * DAY],
		[/^(an|year)/, 365.25 * DAY]
	];
	/** « il y a 3 ans », « Streamed 2 weeks ago » → intervalle d'âge. */
	function parseAge(text) {
		const m = text.match(/(\d+)\s+(second|minute|heure|hour|jour|day|semaine|week|mois|month|années?|ans?|year)/i);
		if (!m) return void 0;
		const unit = UNITS.find(([pattern]) => pattern.test(m[2].toLowerCase()))[1];
		const n = Number(m[1]);
		return {
			from: n * unit,
			to: (n + 1) * unit
		};
	}
	// archives/repere/lib/youtube/transcript.ts
	var PANEL = "PAmodern_transcript_view";
	/** L'identifiant de la vidéo, encodé comme le fait le panneau « Transcription ». */
	function panelParams(videoId) {
		const id = new TextEncoder().encode(videoId);
		const body = [
			10,
			id.length,
			...id,
			24,
			1
		];
		return btoa(String.fromCharCode(170, 9, body.length, ...body));
	}
	/** « 1:02:03 » → 3723. */
	var clockToSeconds = (clock) => clock.split(":").reduce((total, part) => total * 60 + Number(part), 0);
	function parseTranscript(videoId, lang, data, now = Date.now()) {
		const transcript = {
			videoId,
			lang,
			starts: [],
			texts: [],
			fetchedAt: now
		};
		if (!data?.content) {
			if (data?.responseContext) return transcript;
			throw new YoutubeError("format", "Réponse de sous-titres inattendue");
		}
		const sections = data.content.engagementPanelSectionListRenderer?.content?.sectionListRenderer?.contents;
		if (!Array.isArray(sections)) throw new YoutubeError("format", "Liste de sous-titres introuvable");
		for (const { itemSectionRenderer: section } of sections) for (const entry of section?.contents ?? []) {
			const item = entry.macroMarkersPanelItemViewModel;
			const line = item?.item?.timelineItemViewModel;
			if (!line) continue;
			const exact = item.onTap?.innertubeCommand?.watchEndpoint?.startTimeSeconds;
			const start = typeof exact === "number" ? exact : clockToSeconds(String(line.timestamp));
			const text = (line.contentItems ?? []).map((c) => c.transcriptSegmentViewModel?.simpleText ?? "").join(" ").trim();
			if (!Number.isFinite(start)) throw new YoutubeError("format", "Ligne de sous-titres sans horaire");
			if (!text) continue;
			transcript.starts.push(start);
			transcript.texts.push(text);
		}
		if (!transcript.starts.length && sections.length) throw new YoutubeError("format", "Aucune ligne lisible dans les sous-titres");
		return transcript;
	}
	var fetchTranscript = async (videoId, lang, signal) => parseTranscript(videoId, lang, await innertube("get_panel", {
		panelId: PANEL,
		params: panelParams(videoId)
	}, lang, signal));
	// archives/repere/lib/youtube/collection.ts
	var runs = (t) => t?.simpleText ?? t?.runs?.map((r) => r.text).join("") ?? "";
	function toVideo(lockup) {
		if (lockup?.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO" || typeof lockup.contentId !== "string") return void 0;
		const meta = lockup.metadata?.lockupMetadataViewModel;
		const parts = (meta?.metadata?.contentMetadataViewModel?.metadataRows ?? []).flatMap((r) => r.metadataParts ?? []);
		const texts = parts.map((p) => p.text?.content).filter((t) => typeof t === "string");
		const owner = meta?.image?.decoratedAvatarViewModel?.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId;
		const linked = parts.find((p) => p.text?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId?.startsWith("UC"));
		const badge = (lockup.contentImage?.thumbnailViewModel?.overlays ?? []).flatMap((o) => o.thumbnailBottomOverlayViewModel?.badges ?? []).map((b) => b.thumbnailBadgeViewModel?.text).find((t) => typeof t === "string" && /^\d+(:\d{2})+$/.test(t));
		return {
			id: lockup.contentId,
			title: meta?.title?.content ?? lockup.contentId,
			channelId: owner,
			channel: linked?.text.content,
			duration: badge ? clockToSeconds(badge) : void 0,
			age: texts.findLast((t) => parseAge(t) !== void 0)
		};
	}
	function parsePage(data) {
		const list = data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents ?? data?.onResponseReceivedActions?.find((a) => a.appendContinuationItemsAction)?.appendContinuationItemsAction?.continuationItems;
		if (!Array.isArray(list)) {
			if (data?.alerts) throw new YoutubeError("missing", "Playlist introuvable ou privée");
			throw new YoutubeError("format", "Liste de vidéos introuvable");
		}
		const header = data.header?.playlistHeaderRenderer;
		const count = runs(header?.numVideosText).replace(/[^\d]/g, "");
		const token = list.map((i) => i.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token).find((t) => typeof t === "string");
		const videos = list.map((i) => toVideo(i.lockupViewModel)).filter((v) => v !== void 0);
		if (!videos.length && list.some((i) => i.lockupViewModel)) throw new YoutubeError("format", "Vidéos illisibles dans la liste");
		return {
			title: data.metadata?.playlistMetadataRenderer?.title,
			owner: runs(header?.ownerText) || void 0,
			total: count ? Number(count) : void 0,
			videos,
			continuation: token
		};
	}
	async function fetchPage(target, lang, signal) {
		return parsePage(await innertube("browse", "listId" in target ? { browseId: `VL${target.listId}` } : target, lang, signal));
	}
	function parseFeed(xml) {
		return [...new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("entry")].flatMap((entry) => {
			const text = (tag) => entry.getElementsByTagName(tag)[0]?.textContent ?? "";
			const id = text("yt:videoId");
			const publishedAt = Date.parse(text("published"));
			return id && Number.isFinite(publishedAt) ? [{
				id,
				title: text("title"),
				publishedAt
			}] : [];
		});
	}
	// archives/repere/lib/spans.ts
	/** Réunit les positions distantes d'au plus `gap` : des repères collés se liraient comme un code-barres. */
	function spans(positions, gap) {
		const out = [];
		for (const x of [...positions].sort((a, b) => a - b)) {
			const last = out.at(-1);
			if (last && x - last[1] <= gap) last[1] = x;
			else out.push([x, x]);
		}
		return out;
	}
	// archives/repere/entrypoints/youtube.content/player.ts
	/** Pilotage du lecteur YouTube : saut, extraits et repères. */
	var video = () => document.querySelector("#movie_player video");
	var adShowing = () => document.querySelector("#movie_player.ad-showing") !== null;
	/** Attend que la vidéo elle-même soit prête : pendant une publicité, sauter n'aurait aucun effet. */
	async function ready(signal) {
		const deadline = Date.now() + 9e4;
		while (!signal.aborted && Date.now() < deadline) {
			const v = video();
			if (v && v.readyState >= 1 && !adShowing()) return v;
			await new Promise((r) => setTimeout(r, 150));
		}
	}
	var current = new AbortController();
	/** Toute nouvelle action annule la précédente. */
	function stop() {
		current.abort();
		current = new AbortController();
	}
	async function play(time) {
		stop();
		const { signal } = current;
		const v = await ready(signal);
		if (!v || signal.aborted) return;
		v.currentTime = time;
		await v.play().catch(() => {});
	}
	/** Joue un extrait, puis prévient. Si l'utilisateur sort lui-même du passage, on lui rend la main. */
	async function segment(start, end, onEnd, onCancel) {
		stop();
		const { signal } = current;
		const finish = (callback) => {
			stop();
			callback();
		};
		const v = await ready(signal);
		if (signal.aborted) return;
		if (!v) return finish(onCancel);
		v.currentTime = start;
		v.addEventListener("seeking", () => {
			if (!adShowing() && (v.currentTime < start - 2 || v.currentTime > end)) finish(onCancel);
		}, { signal });
		v.addEventListener("timeupdate", () => {
			if (adShowing() || v.seeking || v.currentTime < end) return;
			v.pause();
			finish(onEnd);
		}, { signal });
		v.addEventListener("ended", () => finish(onEnd), { signal });
		await v.play().catch(() => {});
	}
	function onTime(listener) {
		let last = 0;
		const handler = (e) => {
			const now = Date.now();
			if (e.target !== video() || adShowing() || now - last < 400) return;
			last = now;
			listener(e.target.currentTime);
		};
		document.addEventListener("timeupdate", handler, true);
		return () => document.removeEventListener("timeupdate", handler, true);
	}
	var painted;
	/** Annule une pose de repères encore en attente, par exemple pendant une publicité. */
	var painting = new AbortController();
	/**
	* Convertit un instant en abscisse. Avec des chapitres, YouTube découpe la barre
	* en morceaux séparés par de petits vides : il faut retrouver le bon morceau.
	*/
	function positions(bar, times, duration) {
		const pieces = [...bar.querySelectorAll(".ytp-chapter-hover-container, .ytChapteredProgressBarChapteredPlayerBarChapter")].map((p) => ({
			left: p.offsetLeft,
			width: p.offsetWidth
		}));
		const total = pieces.reduce((sum, p) => sum + p.width, 0);
		if (pieces.length < 2 || total < bar.offsetWidth / 2) return times.map((t) => t / duration * bar.offsetWidth);
		return times.map((t) => {
			let rest = t / duration * total;
			for (const piece of pieces) {
				if (rest <= piece.width) return piece.left + rest;
				rest -= piece.width;
			}
			return bar.offsetWidth;
		});
	}
	async function showMarks(times) {
		painting.abort();
		painted?.watcher.disconnect();
		painted?.resizer.disconnect();
		painted?.layer.remove();
		painted = void 0;
		if (!times.length) return;
		painting = new AbortController();
		const { signal } = painting;
		const v = await ready(signal);
		const bar = document.querySelector("#movie_player .ytp-progress-bar, .ytPlayerProgressBarProgressBar");
		if (!v || !bar || signal.aborted) return;
		const layer = document.createElement("div");
		layer.className = "repere-marks";
		layer.setAttribute("aria-hidden", "true");
		let redrawing = 0;
		const draw = () => {
			redrawing = 0;
			if (!Number.isFinite(v.duration) || v.duration <= 0) return;
			layer.replaceChildren(...spans(positions(bar, times, v.duration), 7).map(([from, to]) => {
				const mark = document.createElement("i");
				mark.style.left = `${Math.round(from)}px`;
				mark.style.width = `${Math.round(to - from) + 4}px`;
				return mark;
			}));
		};
		const redraw = () => redrawing ||= requestAnimationFrame(draw);
		const watcher = new MutationObserver(redraw);
		const chapters = bar.querySelector(".ytp-chapters-container");
		if (chapters) watcher.observe(chapters, {
			childList: true,
			subtree: true,
			attributeFilter: ["style"]
		});
		const resizer = new ResizeObserver(redraw);
		resizer.observe(bar);
		bar.append(layer);
		painted = {
			layer,
			watcher,
			resizer
		};
		draw();
	}
	// archives/repere/lib/text/normalize.ts
	/**
	* Mise à plat du texte : minuscules, sans accents.
	*
	* Le résultat a toujours la même longueur que l'entrée. Une position trouvée
	* dans le texte normalisé désigne donc le même caractère dans l'original, ce
	* qui permet de surligner sans table de correspondance.
	*/
	var MARKS = /[\u0300-\u036f]/g;
	var strip = (s) => s.normalize("NFD").replace(MARKS, "").normalize("NFC").toLowerCase();
	function normalize(text) {
		const typographic = text.replace(/[’‘ʼ]/g, "'");
		const whole = strip(typographic);
		if (whole.length === typographic.length) return whole;
		let out = "";
		for (let i = 0; i < typographic.length; i++) {
			const c = typographic[i];
			const flat = strip(c);
			out += flat.length === 1 ? flat : flat.length === 0 ? "\u0001" : c;
		}
		return out;
	}
	var WORD = /[\p{L}\p{N}]+/gu;
	var words = (normalized) => normalized.match(WORD) ?? [];
	// archives/src/page/ecrites.ts
	/** Les mois des langues de l'extension, entiers ou abrégés, et tels qu'une date les décline (« 12 января »). Un même mot pour deux mois ne dit rien. */
	var mois = () => {
		const noms = /* @__PURE__ */ new Map(), doubles = /* @__PURE__ */ new Set();
		for (const l of [
			"fr",
			"en",
			"de",
			"es",
			"it",
			"pt",
			"pl",
			"ru"
		]) for (const month of ["long", "short"]) for (const o of [{ month }, {
			month,
			day: "numeric"
		}]) {
			const f = new Intl.DateTimeFormat(l, {
				...o,
				timeZone: "UTC"
			});
			for (let m = 1; m <= 12; m++) {
				const nom = words(normalize(f.formatToParts(Date.UTC(2027, m - 1, 15)).find((p) => p.type === "month").value)).join(" ");
				if (noms.has(nom) && noms.get(nom) !== m) doubles.add(nom);
				noms.set(nom, m);
			}
		}
		for (const nom of doubles) noms.delete(nom);
		return noms;
	};
	/** Préparées à la première date lue : le cadre qui ne fait que jouer une vidéo n'en a pas besoin. */
	var outils;
	var preparer = () => {
		const noms = mois(), tous = [...noms.keys()].sort((a, b) => b.length - a.length).join("|");
		return {
			noms,
			jourMois: new RegExp(`(?<!\\p{N})(\\d{1,2})(?:er|st|nd|rd|th|o)? (?:de |of |di )?(${tous})(?: de| del| do| of)? (\\d{4})(?!\\p{N})`, "gu"),
			moisJour: new RegExp(`(?<![\\p{L}\\p{N}])(${tous}) (\\d{1,2})(?:st|nd|rd|th)? (\\d{4})(?!\\p{N})`, "gu")
		};
	};
	/** Une ligne qui parle d'un live. Plus courte que `COURTE`, une ligne n'est faite que de sa date. */
	var DIT_LIVE = /(?<!\p{L})(?:lives?|vods?|stream\p{L}*|gestreamt|replays?|redif\p{L}*|diffus\p{L}*|directs?|directo|diretta|ao vivo|transmi\p{L}*|emitid\p{L}*|ubertragung|aufzeichnung|date)(?!\p{L})|трансляц|стрим|эфир|配信|放送|直播|录播/u;
	var COURTE = 40;
	var iso = (a, m, j) => {
		const an = a < 100 ? 2e3 + a : a, d = new Date(Date.UTC(an, m - 1, j));
		return an > 2004 && an < 2100 && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? [d.toISOString().slice(0, 10)] : [];
	};
	/** Les dates complètes de ce texte. `titre` : il ne parle que de la vidéo, chaque date compte. */
	function datesEcrites(texte, titre = false) {
		const out = /* @__PURE__ */ new Map(), { noms, jourMois, moisJour } = outils ??= preparer();
		const poser = (...jours) => {
			if (jours.length) out.set([...new Set(jours)].sort().join(), [...new Set(jours)].sort());
		};
		for (const brute of texte.split("\n")) {
			const ligne = brute.replace(/https?:\/\/\S+/g, " "), p = words(normalize(ligne)).join(" ");
			if (!titre && p.length > COURTE && !DIT_LIVE.test(p)) continue;
			for (const [, j, m, a] of ligne.matchAll(/(?<!\d[/.-]?)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![/.-]?\d)/g)) poser(...iso(+a, +m, +j), ...iso(+a, +j, +m));
			for (const [, a, m, j] of ligne.matchAll(/(?<!\d[/.-]?)(\d{4})(?:[/.-]|年\s?)(\d{1,2})(?:[/.-]|月\s?)(\d{1,2})(?![/.-]?\d)/g)) poser(...iso(+a, +m, +j));
			for (const [, j, m, a] of p.matchAll(jourMois)) poser(...iso(+a, noms.get(m), +j));
			for (const [, m, j, a] of p.matchAll(moisJour)) poser(...iso(+a, noms.get(m), +j));
		}
		return [...out.values()];
	}
	// archives/src/cadre/second.ts
	/** Au-delà de deux secondes et demie d'écart, on saute ; en deçà, on accélère ou l'on ralentit, sans coupure dans l'image. */
	var SAUT = 2.5, JUSTE = .25;
	/** De combien on presse, ou l'on retient : assez peu pour que cela ne s'entende pas ; muette, elle se recale en trois secondes. */
	var presse = (loin, muette) => muette ? .25 : loin > 1 ? .15 : .06;
	/** Un saut a le temps de se charger avant le suivant. */
	var ENTRE_SAUTS = 6e3;
	/** Le temps de se charger, la première a avancé. */
	var AVANCE = .5;
	var lisible = () => {
		const v = video();
		return v && v.readyState >= 1 && !adShowing() ? v : void 0;
	};
	/** Dit où en est ce lecteur, deux fois par seconde et à chaque geste. */
	function raconter(dire) {
		const arret = new AbortController();
		const dis = () => {
			const v = lisible();
			dire(v ? {
				event: "etat",
				time: v.currentTime,
				marche: !v.paused && !v.ended && !v.seeking && v.readyState >= 3,
				vitesse: v.playbackRate
			} : {
				event: "etat",
				marche: false
			});
		};
		for (const e of [
			"play",
			"playing",
			"pause",
			"seeking",
			"seeked",
			"ratechange",
			"waiting",
			"ended"
		]) document.addEventListener(e, dis, {
			capture: true,
			signal: arret.signal
		});
		const battement = setInterval(dis, 500);
		arret.signal.addEventListener("abort", () => clearInterval(battement));
		dis();
		return () => arret.abort();
	}
	/** Ce que l'on a demandé à ce lecteur : une pause qui n'en vient pas est celle de la personne. */
	var voulue;
	var dernierSaut = 0, derniere = 0;
	/** Ce que son dernier événement a dit de la lecture. */
	var vu;
	var laissee = false;
	/** `reveiller` : presser le bouton d'un lecteur encore sur sa vignette. */
	function suivre({ time, marche, vitesse }, reveiller) {
		const v = lisible();
		if (!v) {
			if (marche && !adShowing()) reveiller();
			return;
		}
		if (vu?.v === v && vu.marche === v.paused && !laissee) {
			laissee = true;
			return;
		}
		laissee = false;
		if (time === void 0) {
			voulue = false;
			if (!v.paused) v.pause();
			return;
		}
		const ecart = time - v.currentTime, loin = Math.abs(ecart), t = Date.now();
		if (Math.abs(time - derniere) > SAUT) dernierSaut = 0;
		derniere = time;
		if (!v.seeking && loin > (marche ? SAUT : JUSTE) && (!marche || t - dernierSaut > ENTRE_SAUTS)) {
			dernierSaut = t;
			v.currentTime = time + (marche ? AVANCE : 0);
		}
		const allure = vitesse * (marche && loin > JUSTE && loin <= SAUT ? 1 + Math.sign(ecart) * presse(loin, v.muted) : 1);
		if (Math.abs(v.playbackRate - allure) > .001) v.playbackRate = allure;
		voulue = marche;
		if (marche && v.paused) v.play().catch(() => {});
		else if (!marche && !v.paused) v.pause();
	}
	/** Une pause, ou une reprise, faite à la main dans le second lecteur : elle vaut pour les deux. */
	function surGeste(dire) {
		const arret = new AbortController();
		const voir = (e) => {
			const v = lisible(), marche = e.type === "play";
			if (e.target instanceof HTMLVideoElement) vu = {
				v: e.target,
				marche
			};
			if (!v || e.target !== v || voulue === void 0 || voulue === marche || v.ended) return;
			voulue = marche;
			dire({
				event: "geste",
				marche
			});
		};
		for (const e of ["play", "pause"]) document.addEventListener(e, voir, {
			capture: true,
			signal: arret.signal
		});
		return () => {
			arret.abort();
			voulue = vu = void 0;
		};
	}
	function marcher(marche) {
		const v = lisible();
		if (marche) v?.play().catch(() => {});
		else v?.pause();
	}
	/** Le son d'un seul des deux. Le bouton de YouTube d'abord : lui seul tient son dessin à jour. */
	async function son(muet, signal) {
		const fin = Date.now() + 9e4;
		let v = video();
		while (!(v && v.readyState >= 1) && !signal.aborted && Date.now() < fin) {
			await new Promise((r) => setTimeout(r, 150));
			v = video();
		}
		if (!v || signal.aborted || v.muted === muet) return;
		document.querySelector("#movie_player .ytp-mute-button")?.click();
		if (v.muted !== muet) v.muted = muet;
	}
	// archives/src/contrat.ts
	/** Ce que la page peut demander au cadre YouTube. Rien d'autre n'est accepté. */
	var DEHORS = "https://www.twitch.tv";
	var YOUTUBE = "https://www.youtube.com";
	// archives/src/cadre/cadre.ts
	var RE_CHAINE = /^UC[\w-]{22}$/;
	var RE_LISTE = /^[A-Z]{2}[\w-]{8,60}$/;
	var RE_VIDEO = /^[\w-]{11}$/;
	/** L'onglet « Playlists », classé par « Dernière vidéo ajoutée » : la même valeur pour toutes les chaînes. */
	var ONGLET = "EglwbGF5bGlzdHMYBCABuAEAkgMA8gYECgJCAA%3D%3D";
	var tous = (o, cle, out = []) => {
		if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
			if (k === cle) out.push(v);
			tous(v, cle, out);
		}
		return out;
	};
	var texte = (t) => t?.simpleText ?? t?.content ?? t?.runs?.map((r) => r.text).join("") ?? "";
	var image = (sources) => {
		const url = sources?.at?.(-1)?.url;
		if (typeof url !== "string") return void 0;
		const u = new URL(url.startsWith("//") ? `https:${url}` : url);
		return u.protocol === "https:" && /^yt3\.(ggpht|googleusercontent)\.com$/.test(u.hostname) ? u.href : void 0;
	};
	/** YouTube laisse ranger deux fois la même vidéo dans une playlist : à l'écran, elle n'y est qu'une fois. */
	var uniques = (l) => {
		const vus = /* @__PURE__ */ new Set();
		return l.filter((x) => !vus.has(x.id) && vus.add(x.id));
	};
	var exiger = (ok, quoi) => {
		if (!ok) throw new YoutubeError("missing", quoi);
	};
	var chaineDe = (d) => {
		const m = d?.metadata?.channelMetadataRenderer;
		if (!m || !RE_CHAINE.test(m.externalId)) return void 0;
		return {
			id: m.externalId,
			titre: String(m.title ?? ""),
			pseudo: String(m.vanityChannelUrl ?? "").split("/").pop() || void 0,
			description: String(m.description ?? "").slice(0, 600)
		};
	};
	function lirePlaylists(d) {
		const chaine = chaineDe(d);
		if (!d?.contents && !d?.onResponseReceivedActions) {
			if (d?.alerts) throw new YoutubeError("missing", "Chaîne introuvable");
			throw new YoutubeError("format", "Page de chaîne illisible");
		}
		const onglet = tous(d.contents, "tabRenderer").find((t) => t.selected);
		const adresse = onglet?.endpoint?.commandMetadata?.webCommandMetadata?.url ?? "";
		if (onglet && !adresse.endsWith("/playlists")) return {
			chaine,
			playlists: []
		};
		const corps = onglet?.content ?? d.onResponseReceivedActions;
		const playlists = tous(corps, "lockupViewModel").filter((l) => l.contentType === "LOCKUP_CONTENT_TYPE_PLAYLIST" && RE_LISTE.test(l.contentId)).map((l) => {
			const badge = tous(l.contentImage, "thumbnailBadgeViewModel").map((b) => b.text).find((t) => /\d/.test(t ?? ""));
			const source = tous(l.contentImage, "sources").flat().map((s) => s?.url).find((u) => /\/vi(?:_webp)?\/[\w-]{11}\//.test(u ?? ""));
			return {
				id: l.contentId,
				titre: texte(l.metadata?.lockupMetadataViewModel?.title) || l.contentId,
				nombre: badge ? Number(badge.replace(/[^\d]/g, "")) : void 0,
				vignette: source?.match(/\/vi(?:_webp)?\/([\w-]{11})\//)?.[1]
			};
		});
		const suite = tous(corps, "continuationItemRenderer").map((c) => c.continuationEndpoint?.continuationCommand?.token).find((t) => typeof t === "string");
		return {
			chaine,
			playlists: uniques(playlists),
			suite
		};
	}
	/** Les chaînes que celle-ci cite : ses liens, sa description, et celles qu'elle met en avant. */
	async function chainesCitees(chaine, lang, signal) {
		const d = await innertube("browse", { browseId: chaine }, lang, signal);
		const out = [];
		const poser = (titre, url) => {
			const m = url.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/((?:@|channel\/|c\/|user\/)?[^/?#\s]+)/i);
			if (m && !/^(watch|playlist|shorts|live|embed|results|hashtag)$/i.test(m[1])) out.push({
				titre,
				url: `${YOUTUBE}/${m[1]}`
			});
		};
		const liens = (t) => {
			for (const [u] of t.matchAll(/(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/[^\s"'<>)]+/gi)) poser("", u);
		};
		liens(String(d.metadata?.channelMetadataRenderer?.description ?? ""));
		for (const c of [...tous(d.contents, "gridChannelRenderer"), ...tous(d.contents, "channelRenderer")]) if (RE_CHAINE.test(c.channelId) && c.channelId !== chaine) out.push({
			titre: texte(c.title),
			url: `${YOUTUBE}/channel/${c.channelId}`
		});
		for (const l of tous(d.contents, "lockupViewModel")) if (l.contentType === "LOCKUP_CONTENT_TYPE_CHANNEL" && RE_CHAINE.test(l.contentId) && l.contentId !== chaine) out.push({
			titre: texte(l.metadata?.lockupMetadataViewModel?.title),
			url: `${YOUTUBE}/channel/${l.contentId}`
		});
		const jeton = tous(tous(d.header, "attributionViewModel"), "continuationCommand").map((c) => c.token).find((t) => typeof t === "string");
		if (jeton) {
			const p = await innertube("browse", { continuation: jeton }, lang, signal).catch(() => void 0);
			for (const l of tous(p, "channelExternalLinkViewModel")) poser(texte(l.title), texte(l.link));
			for (const a of tous(p, "aboutChannelViewModel")) liens(String(a.description ?? ""));
		}
		return [...new Map(out.map((x) => [x.url.toLowerCase(), x])).values()].slice(0, 40);
	}
	/** Où une chaîne dit que son streamer diffuse : c'est ce qui prouve qu'elle est bien la sienne. */
	async function lireRenvois(chaine, lang, signal) {
		const d = await innertube("browse", { browseId: chaine }, lang, signal);
		const textes = [String(d.metadata?.channelMetadataRenderer?.description ?? "")];
		const jeton = tous(tous(d.header, "attributionViewModel"), "continuationCommand").map((c) => c.token).find((t) => typeof t === "string");
		if (jeton) {
			const p = await innertube("browse", { continuation: jeton }, lang, signal);
			for (const l of tous(p, "channelExternalLinkViewModel")) textes.push(texte(l.link));
		}
		const twitch = [...textes.join(" ").matchAll(/twitch\.tv\/([a-z0-9_]{2,25})(?![a-z0-9_])/gi)].map((m) => m[1].toLowerCase());
		return {
			twitch: [...new Set(twitch)],
			description: textes[0].slice(0, 1500)
		};
	}
	async function lireFlux(liste, signal) {
		exiger(RE_LISTE.test(liste), "Playlist invalide");
		let r;
		try {
			r = await fetch(`${YOUTUBE}/feeds/videos.xml?playlist_id=${encodeURIComponent(liste)}`, {
				credentials: "omit",
				signal
			});
		} catch (e) {
			if (signal.aborted) throw e;
			throw new YoutubeError("offline", "YouTube est injoignable");
		}
		if (r.status === 404) return [];
		if (r.status === 429 || r.status === 403) throw new YoutubeError("blocked", `Flux : ${r.status}`);
		if (!r.ok) throw new YoutubeError("retry", `Flux : ${r.status}`);
		const xml = await r.text();
		const entrees = [...new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("entry")];
		const lire = (e, balise) => e.getElementsByTagName(balise)[0]?.textContent ?? "";
		const ecrites = new Map(entrees.map((e) => [lire(e, "yt:videoId"), datesEcrites(lire(e, "media:description"))]));
		return parseFeed(xml).map((e) => ecrites.get(e.id)?.length ? {
			...e,
			ecrites: ecrites.get(e.id)
		} : e);
	}
	/** Un lecteur encore sur sa vignette n'a pas chargé la vidéo : on presse son propre bouton, comme le ferait la souris. */
	function reveiller() {
		const v = video();
		if (v && v.readyState >= 1) return;
		document.querySelector("#movie_player .ytp-large-play-button, .ytmCuedOverlayPlayButton")?.click();
	}
	/** Un mot sur la vidéo, le temps de le lire. */
	function ecrire(mot) {
		document.querySelector(".tse-dit")?.remove();
		const dit = document.createElement("div");
		dit.className = "tse-dit";
		dit.textContent = mot;
		(document.querySelector("#movie_player") ?? document.body).append(dit);
		setTimeout(() => dit.remove(), 4e3);
	}
	/** Prévient quand la vidéo est finie, ou quand YouTube refuse de la lire ici. */
	function surveiller(dire) {
		const arret = new AbortController();
		document.addEventListener("ended", (e) => {
			const v = video();
			if (v && e.target === v && !adShowing() && v.duration > 60 && v.currentTime > v.duration - 3) dire({ event: "fin" });
		}, {
			capture: true,
			signal: arret.signal
		});
		const guet = setInterval(() => {
			if (![...document.querySelectorAll("#movie_player .ytp-error, #movie_player.ytp-embed-error, yt-player-interstitial-renderer")].some((e) => e.checkVisibility())) return;
			clearInterval(guet);
			dire({ event: "refus" });
		}, 700);
		arret.signal.addEventListener("abort", () => clearInterval(guet));
		return () => arret.abort();
	}
	/** Où un saut s'arrête. `onTime` espace ses nouvelles : en pause, le dernier de plusieurs sauts rapprochés ne se disait pas. */
	function surSaut(dire) {
		const arret = new AbortController();
		document.addEventListener("seeked", (e) => {
			const v = video();
			if (v && e.target === v && !adShowing()) dire({
				event: "time",
				time: v.currentTime
			});
		}, {
			capture: true,
			signal: arret.signal
		});
		return () => arret.abort();
	}
	var recit;
	/** `fin` s'arrête avec le canal : ce qui écoute le lecteur s'arrête aussi. */
	var reponses = (dire, fin) => ({
		async adresse({ url, lang }, s) {
			const u = new URL(url);
			exiger(u.origin === YOUTUBE, "Adresse hors de YouTube");
			const r = await innertube("navigation/resolve_url", { url: u.href }, lang, s);
			const b = r?.endpoint?.browseEndpoint?.browseId;
			const w = r?.endpoint?.watchEndpoint;
			if (RE_CHAINE.test(b)) return {
				genre: "chaine",
				cle: b
			};
			if (typeof b === "string" && b.startsWith("VL")) return {
				genre: "playlist",
				cle: b.slice(2)
			};
			if (w?.playlistId && RE_LISTE.test(w.playlistId)) return {
				genre: "playlist",
				cle: w.playlistId
			};
			return { genre: "autre" };
		},
		async playlists(p, s) {
			if ("suite" in p) return lirePlaylists(await innertube("browse", { continuation: p.suite }, p.lang, s));
			exiger(RE_CHAINE.test(p.chaine), "Chaîne invalide");
			return lirePlaylists(await innertube("browse", {
				browseId: p.chaine,
				params: ONGLET
			}, p.lang, s));
		},
		async liste({ id, lang }, s) {
			exiger(RE_LISTE.test(id), "Playlist invalide");
			const d = await innertube("browse", { browseId: `VL${id}` }, lang, s);
			const page = parsePage(d);
			const chiffres = (tous(d.sidebar, "stats")[0] ?? []).map(texte);
			const nombre = chiffres.find((t) => /vid[ée]os?$/i.test(t))?.replace(/[^\d]/g, "");
			const maj = chiffres.find((t) => /^(mise à jour|dernière modification|updated|last updated)/i.test(t));
			const auteur = tous(d.sidebar, "videoOwnerRenderer")[0]?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
			return {
				...page,
				videos: uniques(page.videos),
				total: nombre ? Number(nombre) : page.total,
				maj,
				chaine: RE_CHAINE.test(auteur) ? auteur : void 0
			};
		},
		flux: ({ liste }, s) => lireFlux(liste, s),
		async cherche({ q, lang }, s) {
			return tous(await innertube("search", {
				query: String(q).slice(0, 100),
				params: "EgIQAg=="
			}, lang, s), "channelRenderer").filter((c) => RE_CHAINE.test(c.channelId)).slice(0, 8).map((c) => ({
				id: c.channelId,
				titre: texte(c.title),
				avatar: image(c.thumbnail?.thumbnails),
				description: texte(c.descriptionSnippet),
				abonnes: texte(c.videoCountText),
				pseudo: texte(c.subscriberCountText)
			}));
		},
		citees: ({ chaine, lang }, s) => (exiger(RE_CHAINE.test(chaine), "Chaîne invalide"), chainesCitees(chaine, lang, s)),
		renvois: ({ chaine, lang }, s) => (exiger(RE_CHAINE.test(chaine), "Chaîne invalide"), lireRenvois(chaine, lang, s)),
		async auteur({ video }, s) {
			exiger(RE_VIDEO.test(video), "Vidéo invalide");
			const r = await fetch(`${YOUTUBE}/oembed?format=json&url=${encodeURIComponent(`${YOUTUBE}/watch?v=${video}`)}`, {
				credentials: "omit",
				signal: s
			});
			exiger(r.ok, "Vidéo introuvable");
			return { url: String((await r.json()).author_url ?? "") };
		},
		async jour({ video, lang }, s) {
			exiger(RE_VIDEO.test(video), "Vidéo invalide");
			return { texte: texte(tous(await innertube("updated_metadata", { videoId: video }, lang, s), "dateText")[0]) };
		},
		transcript: ({ videoId, lang }, s) => (exiger(RE_VIDEO.test(videoId), "Vidéo invalide"), fetchTranscript(videoId, lang, s)),
		async list({ target, lang }, s) {
			const page = await fetchPage(target, lang, s);
			return {
				...page,
				videos: uniques(page.videos)
			};
		},
		play: ({ time, dit }) => (reveiller(), dit && ecrire(dit), play(time)),
		segment: ({ start, end }) => (reveiller(), segment(start, end, () => dire({ event: "segment-end" }), () => dire({ event: "segment-cancel" }))),
		stop: () => stop(),
		marks: ({ times }) => showMarks(times),
		raconter: () => {
			recit?.();
			recit = raconter(dire);
			fin.addEventListener("abort", recit);
		},
		suivre: (p) => suivre(p, reveiller),
		marcher: ({ marche }) => marcher(marche),
		son: ({ muet }, s) => son(muet, s)
	});
	/** Répond aux demandes de la page, une par une ou ensemble, et oublie celles qu'elle abandonne. */
	function servir(port, faire) {
		const enCours = /* @__PURE__ */ new Map();
		port.onmessage = async ({ data: d }) => {
			if ("cancel" in d) return enCours.get(d.id)?.abort();
			const arret = new AbortController();
			enCours.set(d.id, arret);
			const rendre = (r) => {
				if (!arret.signal.aborted) port.postMessage(r);
			};
			try {
				rendre({
					id: d.id,
					result: await faire[d.method](d.params, arret.signal)
				});
			} catch (e) {
				rendre({
					id: d.id,
					error: e instanceof Error ? e.message : String(e),
					kind: e instanceof YoutubeError ? e.kind : "format"
				});
			} finally {
				enCours.delete(d.id);
			}
		};
	}
	var DESSUS = location.ancestorOrigins?.[0];
	if (window.parent !== window && (!DESSUS || DESSUS === "null" || DESSUS === "https://www.twitch.tv")) {
		const muette = !!document.querySelector("#captcha-form") || location.pathname === "/embed/" && ![...document.scripts].some((s) => s.textContent.includes("\"INNERTUBE_CLIENT_VERSION\":\""));
		const annoncer = () => window.parent.postMessage({
			tse: "archives-cadre",
			muette
		}, DEHORS);
		let arreter;
		window.addEventListener("message", (e) => {
			if (e.origin !== "https://www.twitch.tv" || e.source !== window.parent) return;
			if (e.data?.tse === "archives-la") return annoncer();
			if (e.data?.tse !== "archives-port" || !e.ports[0]) return;
			const port = e.ports[0];
			arreter?.();
			const dire = (n) => port.postMessage(n);
			const fin = new AbortController();
			servir(port, reponses(dire, fin.signal));
			for (const f of [
				onTime((time) => dire({
					event: "time",
					time
				})),
				surSaut(dire),
				surveiller(dire),
				surGeste(dire)
			]) fin.signal.addEventListener("abort", f);
			arreter = () => fin.abort();
		});
		annoncer();
	}
})();
