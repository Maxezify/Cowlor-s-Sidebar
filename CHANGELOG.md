# Notes de version — Release notes

Une section par version, dans les deux langues : c'est elle que la release
GitHub publie (`.github/workflows/release.yml`). Le détail — les mesures, les
essais, ce qui a été écarté — est dans [README.md](README.md).

## 4.33.0.17

### Français

Un audit complet de l'extension, et les défauts qu'il a trouvés.

- **Une réponse abîmée de Twitch ne coûte plus que la chaîne concernée.** Un
  seul champ inattendu faisait perdre la relecture de tout un lot de chaînes :
  leurs durées, leurs spectateurs et leurs catégories restaient en l'état. Dans
  un co-stream, elle ne coûte plus que le participant.
- **Un module en panne n'arrête plus les autres.** Une erreur au démarrage d'une
  partie secondaire empêchait la barre latérale d'être suivie.
- **Le ruban « À la une »** ne perd plus un défilement commencé pendant qu'il se
  met à jour.
- **Le titre de la barre** ne change plus de taille d'un instant à l'autre sur
  les machines qui posent les lettres au pixel près.
- **Au clavier**, le panneau s'ouvre sur un lien « Aller au contenu » : plus
  besoin de traverser toutes les sections.
- **Aux lecteurs d'écran**, le drapeau d'une carte dit sa langue, une vignette
  de l'accueil dit la durée et l'audience qu'elle affiche, les messages
  du panneau s'annoncent, et le champ du rapport a un nom.
- **Un titre de direct démesuré** ne peut plus ralentir la page.
- **Top Chaînes** ne manque plus une mise à jour quand un co-stream se termine à
  l'instant même où le classement se range.
- **Échap pressé pendant que le zapping passe en plein écran** le ferme, au lieu
  de le laisser ouvert dans la fenêtre.
- **Sous Firefox**, le rapport de la salle n'annonce plus « 0 » pour les tâches
  longues, que ce navigateur ne mesure pas : il le dit.

Aucune permission demandée, aucun réglage changé.

### English

A full audit of the extension, and the defects it found.

- **A malformed answer from Twitch now costs only the channel it concerns.** A
  single unexpected field used to lose the refresh of a whole batch of channels:
  their uptimes, viewer counts and categories stayed as they were. In a
  co-stream, it now costs only that participant.
- **A failing module no longer stops the others.** An error while a secondary
  part was starting kept the sidebar from being watched at all.
- **The "Featured" ribbon** no longer loses a scroll that starts while it is
  updating.
- **The sidebar title** no longer changes size from one moment to the next on
  machines that place letters on whole pixels.
- **With the keyboard**, the panel opens on a "Skip to content" link: no more
  going through every section.
- **For screen readers**, the flag on a card says its language, a home page
  thumbnail says the uptime and audience it shows, the panel's
  messages are announced, and the report field has a name.
- **An oversized stream title** can no longer slow the page down.
- **Top Channels** no longer misses an update when a co-stream ends at the very
  moment the ranking is being sorted.
- **Escape pressed while the zapping is going full screen** closes it, instead of
  leaving it open in the window.
- **Under Firefox**, the room's report no longer announces "0" long tasks, which
  this browser does not measure: it says so.

No permission requested, no setting changed.
