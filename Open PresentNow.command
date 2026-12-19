#!/bin/zsh
cd -- "${0:A:h}" || exit 1
/usr/bin/open -a "Google Chrome" "$PWD/PresentNow.html"
