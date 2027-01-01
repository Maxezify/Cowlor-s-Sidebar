#!/usr/bin/env bash
# Ce dont un navigateur a besoin sur une machine de GitHub.
#
#   reserve.sh telecharger NAVIGATEUR    le navigateur et les paquets, dans ~/.cache
#   reserve.sh installer NAVIGATEUR      les paquets, depuis ~/.cache, sans réseau
set -euo pipefail
quoi=$1 navigateur=$2
paquets=~/.cache/tse-paquets

# Les machines de GitHub ont déjà les bibliothèques des deux navigateurs : il ne
# leur manque que des polices. Inter est celle de Twitch — sans elle, les titres
# se mesurent dans une autre — ; les suivantes écrivent le japonais, le chinois
# et le thaï, comme les paquets que Playwright demande.
liste=(fonts-inter fonts-ipafont-gothic fonts-wqy-zenhei fonts-tlwg-loma-otf fonts-freefont-ttf fonts-unifont)
# Sans carte son, Firefox ne démarre aucun AudioContext : le calage par le son
# n'aurait rien à écouter. Une sortie vide suffit.
[ "$navigateur" = firefox ] && liste+=(pulseaudio pulseaudio-utils)

telecharger() {
  npx playwright install "$navigateur"
  # LE MIROIR D'UBUNTU EST PARFOIS TRÈS LENT, d'une machine à l'autre : cent
  # kilo-octets par seconde, et rien n'échoue. Une minute et demie, puis un autre
  # miroir ; ce qui est déjà arrivé n'est pas redemandé.
  sudo apt-get clean
  local essai
  for essai in 1 2 3; do
    if sudo timeout 90 apt-get update -qq \
      && sudo timeout 90 apt-get install -y -qq --no-install-recommends --download-only "${liste[@]}"; then
      mkdir -p "$paquets"
      cp /var/cache/apt/archives/*.deb "$paquets/"
      return
    fi
    echo "::warning title=Miroir d'Ubuntu trop lent::essai $essai sur 3, puis un autre miroir"
    if [ -f /etc/apt/apt-mirrors.txt ]; then sudo sed -i '/azure/d' /etc/apt/apt-mirrors.txt; fi
  done
  exit 1
}

installer() {
  sudo dpkg -i "$paquets"/*.deb > /dev/null
  if [ "$navigateur" = firefox ]; then
    pulseaudio --start --exit-idle-time=-1
    pactl load-module module-null-sink sink_name=vide
    pactl set-default-sink vide
  fi
}

"$quoi"
