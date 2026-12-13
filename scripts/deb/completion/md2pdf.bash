# SPDX-License-Identifier: GPL-3.0-or-later
# What Tab gives after md2pdf, in bash: the Markdown files, the options, the
# person's own printers and templates. Its options are src/cli.ts's, which
# test/completion.test.ts holds it to. zsh's is beside it (_md2pdf).
#
# The package puts it in /usr/share/bash-completion/completions/, which
# bash-completion reads by the command's name, the first time Tab is pressed
# after it.

# _md2pdf_offer name…: those that start with the word typed, a space or an
# accent in them kept by the shell.
_md2pdf_offer() {
  local typed=${cur#[\"\']} name
  typed=${typed//\\/}
  for name in "$@"; do
    [[ $name == "$typed"* ]] || continue
    # Within quotes the name goes as it is.
    [[ $cur == [\"\']* ]] || printf -v name %q "$name"
    COMPREPLY+=("$name")
  done
}

# _md2pdf_paths pattern: the folders, and the files pattern matches.
_md2pdf_paths() {
  local typed=${cur#[\"\']}
  typed=${typed//\\/}
  # readline quotes a path, and ends a folder with its /.
  compopt -o filenames 2> /dev/null
  mapfile -t COMPREPLY < <(
    compgen -d -- "$typed"
    compgen -f -X "!$1" -- "$typed"
  )
}

_md2pdf() {
  local cur=${COMP_WORDS[COMP_CWORD]} prev=${COMP_WORDS[COMP_CWORD - 1]}
  # bash cuts --printer=sample in three words.
  if [[ $cur == = ]]; then
    cur=
  elif [[ $prev == = ]]; then
    prev=${COMP_WORDS[COMP_CWORD - 2]}
  fi
  COMPREPLY=()

  # The person's own folder, or before the first run the package's.
  local space=${MD2PDF_OUTPUT_DIR:-$HOME/Documents/md2pdf}
  [[ -d $space/templates ]] || space=/usr/lib/md2pdf/share

  local font=
  [[ $COMP_CWORD -gt 1 && ${COMP_WORDS[1]} == font ]] && font=1

  # The words typed before this one that are no option, nor an option's value.
  local -a typed=()
  local i ended=
  for ((i = 1; i < COMP_CWORD; i++)); do
    if [[ $ended ]]; then
      typed+=("${COMP_WORDS[i]}")
      continue
    fi
    case ${COMP_WORDS[i]} in
      --) ended=1 ;;
      --printer | --output | -o | --template | --weights)
        [[ ${COMP_WORDS[i + 1]} == = ]] && ((i++))
        ((i++))
        ;;
      -* | =) ;;
      *) typed+=("${COMP_WORDS[i]}") ;;
    esac
  done

  local path
  local -a names=()
  if [[ ! $ended ]]; then
    case $prev in
      --printer)
        for path in "$space"/printers/*.{txt,joboptions}; do
          [[ -e $path ]] || continue
          path=${path##*/}
          names+=("${path%.*}")
        done
        _md2pdf_offer "${names[@]}"
        return
        ;;
      --template)
        for path in "$space"/templates/*/brick.json; do
          [[ -e $path ]] || continue
          path=${path%/*}
          names+=("${path##*/}")
        done
        _md2pdf_offer "${names[@]}"
        return
        ;;
      --output | -o)
        _md2pdf_paths '*.[pP][dD][fF]'
        return
        ;;
      --weights) return ;;
    esac
    if [[ $cur == -* ]]; then
      local options="--json --watch --verbose --printer --output --help --version"
      [[ $font ]] && options="--json --template --weights --italic --no-italic --help --version"
      mapfile -t COMPREPLY < <(compgen -W "$options" -- "$cur")
      return
    fi
  fi

  if [[ $font ]]; then
    # The name of the font is the designer's to type.
    ((${#typed[@]} == 1)) && _md2pdf_offer add
    return
  fi
  _md2pdf_paths '*.[mM][dD]'
  [[ $COMP_CWORD -eq 1 && -n $cur && font == "$cur"* ]] && COMPREPLY+=(font)
  return 0
}

complete -F _md2pdf md2pdf
