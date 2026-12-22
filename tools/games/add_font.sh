#!/bin/sh
# Copies one static typeface and its licence from an unpacked @expo-google-fonts package. Usage: sh tools/games/add_font.sh <package dir> <weight dir> <name>
set -e
D=$(dirname "$0")/../../assets/fonts/games
cp "$1"/package/"$2"/*.ttf "$D"/
cp "$1"/package/LICENSE_FONT "$D"/OFL-"$3".txt
