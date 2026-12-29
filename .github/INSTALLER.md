---

### Installer — Install

| | |
| --- | --- |
| **Chrome, Edge, Brave, Opera, Vivaldi** (150+) | `cowlors-sidebar-chrome-{version}.zip` — décompressez, ouvrez `chrome://extensions`, activez le **mode développeur**, puis **Charger l'extension non empaquetée**. / Unzip, open `chrome://extensions`, turn on **Developer mode**, then **Load unpacked**. |
| **Firefox** (150+) | `cowlors-sidebar-firefox-{version}.zip` — ouvrez `about:debugging#/runtime/this-firefox`, puis **Charger un module complémentaire temporaire**. Non signé par Mozilla : Firefox le retire à sa fermeture. / Open `about:debugging#/runtime/this-firefox`, then **Load Temporary Add-on**. Not signed by Mozilla: Firefox removes it when it closes. |

**Vérifier / Verify** — `sha256sum --check SHA256SUMS`, et la provenance / and the provenance :
`gh attestation verify cowlors-sidebar-chrome-{version}.zip --repo Maxezify/Cowlor-s-Sidebar`
