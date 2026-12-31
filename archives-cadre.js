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
	// archives/repere/lib/rpc.ts
	/** Côté page : répond aux demandes d'un panneau. */
	function serve(port, handlers) {
		const running = /* @__PURE__ */ new Map();
		const send = (message) => {
			try {
				port.postMessage(message);
			} catch {}
		};
		port.onMessage.addListener(async (request) => {
			if ("cancel" in request) {
				running.get(request.id)?.abort();
				return;
			}
			const controller = new AbortController();
			running.set(request.id, controller);
			try {
				const result = await (0, handlers[request.method])(request.params, controller.signal);
				if (!controller.signal.aborted) send({
					id: request.id,
					result
				});
			} catch (e) {
				const kind = e instanceof YoutubeError ? e.kind : "format";
				if (!controller.signal.aborted) send({
					id: request.id,
					error: e instanceof Error ? e.message : String(e),
					kind
				});
			} finally {
				running.delete(request.id);
			}
		});
		port.onDisconnect.addListener(() => {
			for (const controller of running.values()) controller.abort();
		});
	}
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
			chapters: [],
			fetchedAt: now
		};
		if (!data?.content) {
			if (data?.responseContext) return transcript;
			throw new YoutubeError("format", "Réponse de sous-titres inattendue");
		}
		const sections = data.content.engagementPanelSectionListRenderer?.content?.sectionListRenderer?.contents;
		if (!Array.isArray(sections)) throw new YoutubeError("format", "Liste de sous-titres introuvable");
		for (const { itemSectionRenderer: section } of sections) {
			const title = section?.header?.macroMarkersPanelItemViewModel?.item?.timelineChapterViewModel?.title;
			let chapter;
			if (typeof title === "string") chapter = {
				start: 0,
				title: title.replace(/^\p{L}+\s+\d+\s*[:：]\s*/u, "")
			};
			for (const entry of section?.contents ?? []) {
				const item = entry.macroMarkersPanelItemViewModel;
				const line = item?.item?.timelineItemViewModel;
				if (!line) continue;
				const exact = item.onTap?.innertubeCommand?.watchEndpoint?.startTimeSeconds;
				const start = typeof exact === "number" ? exact : clockToSeconds(String(line.timestamp));
				const text = (line.contentItems ?? []).map((c) => c.transcriptSegmentViewModel?.simpleText ?? "").join(" ").trim();
				if (!Number.isFinite(start)) throw new YoutubeError("format", "Ligne de sous-titres sans horaire");
				if (chapter) {
					transcript.chapters.push({
						...chapter,
						start
					});
					chapter = void 0;
				}
				if (!text) continue;
				transcript.starts.push(start);
				transcript.texts.push(text);
			}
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
	/** Pilotage du lecteur YouTube : saut, extraits, repères et bouton. */
	var video = () => document.querySelector(location.pathname.startsWith("/shorts/") ? "#shorts-player video" : "#movie_player video");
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
	/** Ce que la barre doit montrer : les passages trouvés, et les moments évités. */
	var shown = {
		times: [],
		zones: []
	};
	var painted;
	/** Annule une pose de repères encore en attente, par exemple pendant une publicité. */
	var painting = new AbortController();
	var showMarks = (times) => paint({
		...shown,
		times
	});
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
	async function paint(next) {
		shown = next;
		painting.abort();
		painted?.watcher.disconnect();
		painted?.resizer.disconnect();
		painted?.layer.remove();
		painted = void 0;
		const { times, zones } = shown;
		if (!times.length && !zones.length) return;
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
			layer.replaceChildren(...zones.map(({ start, end }) => {
				const [from, to] = positions(bar, [start, Math.min(end, v.duration)], v.duration);
				const zone = document.createElement("b");
				zone.style.left = `${Math.round(from)}px`;
				zone.style.width = `${Math.max(3, Math.round(to - from))}px`;
				return zone;
			}), ...spans(positions(bar, times, v.duration), 7).map(([from, to]) => {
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
			avatar: image(m.avatar?.thumbnails),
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
		return parseFeed(await r.text());
	}
	/** Un lecteur encore sur sa vignette n'a pas chargé la vidéo : on presse son propre bouton, comme le ferait la souris. */
	function reveiller() {
		const v = video();
		if (v && v.readyState >= 1) return;
		document.querySelector("#movie_player .ytp-large-play-button, .ytmCuedOverlayPlayButton")?.click();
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
	var reponses = (dire) => ({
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
			if (RE_VIDEO.test(w?.videoId)) return {
				genre: "video",
				cle: w.videoId
			};
			return { genre: "inconnu" };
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
			const d = await r.json();
			return {
				titre: String(d.author_name ?? ""),
				url: String(d.author_url ?? "")
			};
		},
		transcript: ({ videoId, lang }, s) => (exiger(RE_VIDEO.test(videoId), "Vidéo invalide"), fetchTranscript(videoId, lang, s)),
		async list({ target, lang }, s) {
			const page = await fetchPage(target, lang, s);
			return {
				...page,
				videos: uniques(page.videos)
			};
		},
		play: ({ time }) => (reveiller(), play(time)),
		segment: ({ start, end }) => (reveiller(), segment(start, end, () => dire({ event: "segment-end" }), () => dire({ event: "segment-cancel" }))),
		stop: () => stop(),
		marks: ({ times }) => showMarks(times)
	});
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
			serve({
				postMessage: (m) => port.postMessage(m),
				onMessage: { addListener: (f) => {
					port.onmessage = (m) => f(m.data);
				} },
				onDisconnect: { addListener: () => {} }
			}, reponses(dire));
			const temps = onTime((time) => dire({
				event: "time",
				time
			}));
			const fin = surveiller(dire);
			arreter = () => (temps(), fin());
		});
		annoncer();
	}
})();
