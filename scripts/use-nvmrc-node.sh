# Sourced, silent: puts the Node from .nvmrc first on PATH when it is installed (nvm folder), so jest
# runs on the pinned version, not the shell's default (fake-timer tests loop forever on older Node).
# Falls back quietly to the default Node when that version is not installed.
_want=$(tr -d 'v \n' <"$(git rev-parse --show-toplevel 2>/dev/null || pwd)/.nvmrc" 2>/dev/null)
if [ -n "$_want" ]; then
  _nvm="${NVM_DIR:-$HOME/.nvm}/versions/node"
  if [ -x "$_nvm/v$_want/bin/node" ]; then
    PATH="$_nvm/v$_want/bin:$PATH"
  else
    for _d in "$_nvm"/v"${_want%%.*}".*/bin; do [ -x "$_d/node" ] && PATH="$_d:$PATH"; done
  fi
fi
unset _want _nvm _d
