#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  for bin in "$HOME"/.nvm/versions/node/v*/bin(N/om); do
    if [[ -x "$bin/node" ]]; then export PATH="$bin:$PATH"; break; fi
  done
fi
if ! command -v node >/dev/null; then
  echo "Phone remote needs Node.js 22 or newer. You can still run PresentNow without it."
  exit 1
fi
exec node remote/server.mjs
