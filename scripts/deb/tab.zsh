#!/usr/bin/env -S zsh -f
# SPDX-License-Identifier: GPL-3.0-or-later
# scripts/deb/tab.zsh — what Tab makes of each line read on stdin, at the prompt
# of a real zsh as the system sets it up: each line typed, Tab pressed, and
# the line as it then stands printed. Called by test-deb-in-container.sh.
# zsh has no other way to ask its completion: it only runs at a prompt, here
# one in a terminal of its own (zsh/zpty).
zmodload zsh/zpty
shown=$(mktemp)
zpty prompt "cd ${(q)PWD}; TERM=dumb zsh -f -i"
# Ctrl+X writes the line and empties it. The word is cut in two where it is
# typed, so that its echo is not taken for the answer.
zpty -w prompt "autoload -Uz compinit; compinit -u -D; show() { print -r -- \"\$BUFFER\" >> $shown; BUFFER= }; zle -N show; bindkey '^I' complete-word '^X' show; print RE''ADY"
zpty -r -m prompt ready '*READY*'
asked=0
while IFS= read -r line; do
  zpty -w -n prompt "$line"$'\t\x18'
  ((asked++))
  for wait in {1..100}; do
    (($(wc -l < $shown) >= asked)) && break
    sleep 0.05
    zpty -r -t prompt ready
  done
done
cat $shown
rm $shown
zpty -d prompt
