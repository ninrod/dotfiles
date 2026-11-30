#####
# ag and ripgrep

# apps
alias ag='ag --path-to-ignore ~/.ignore --hidden'

# ripgrep
alias r='rg'
rgf() {
  local extension
  local argument
  local -a rg_arguments=(--files)

  for argument in "$@"; do
    case "$argument" in
      -a)
        rg_arguments+=(--hidden --no-ignore)
        ;;
      -*)
        print -u2 -- "rgf: unknown option: $argument"
        return 2
        ;;
      *)
        if [[ -n "$extension" ]]; then
          print -u2 -- "rgf: only one file extension is supported"
          return 2
        fi
        extension="$argument"
        ;;
    esac
  done

  if [[ -z "$extension" ]]; then
    print -u2 -- "usage: rgf [-a] extension"
    return 2
  fi

  rg "${rg_arguments[@]}" -g "*.$extension"
}

rc() {
  local print_path=0
  if [[ ${1-} == --path ]]; then
    print_path=1
    shift
  fi

  if (( $# != 1 )) || ! [[ $1 =~ '^[A-Za-z]+$' ]]; then
    print -u2 -- 'usage: rc [--path] MASK (initials, e.g. paer or PAER)'
    return 2
  fi
  local mask=${1:u}
  local initial
  local pattern='(^|/)'
  # Match consecutive initials from the start of the basename.
  for initial in ${(s::)mask}; do
    pattern+="$initial"'[^/\p{Lu}]*'
  done
  pattern+='(\p{Lu}[^/]*)?\.(kt|java)$'

  local -a matches
  matches=(${(f)"$(command rg --files -g '*.kt' -g '*.java' |
    command rg --no-config --color=never -- "$pattern")"})

  if (( ${#matches} == 0 )); then
    return 1
  fi

  local -a sort_entries
  local file
  # Sort by basename, with the full path breaking ties.
  for file in "${matches[@]}"; do
    sort_entries+=("${file:t}"$'\0'"${file}")
  done
  sort_entries=("${(@oi)sort_entries}")
  matches=("${(@)sort_entries#*$'\0'}")

  if (( ! print_path )) && [[ ! -t 1 ]]; then
    print -r -l -- "${matches[@]}"
    return 0
  fi

  local fzf_bin="${HOME}/.fzf/bin/fzf"
  if [[ ! -x "$fzf_bin" ]]; then
    fzf_bin="fzf"
  fi

  local -a entries
  for file in "${matches[@]}"; do
    entries+=("${file:t}  "$'\e[2m'"${file:h}"$'\e[0m'$'\t'"${file}")
  done

  local selection
  selection=$(print -r -l -- "${entries[@]}" |
    "$fzf_bin" \
      --ansi \
      --height=70% \
      --delimiter=$'\t' \
      --with-nth=1 \
      --no-sort \
      --select-1 \
      --exit-0 \
      --multi \
      --prompt="rc ($mask)> " \
      --preview 'nl -ba {2} | head -n 120' \
      --preview-window 'down:55%:wrap') || return $?

  local -a selected
  local line
  for line in ${(f)selection}; do
    selected+=("${line#*$'\t'}")
  done
  (( ${#selected} == 0 )) && return 1
  if (( print_path )); then
    command realpath -- "${selected[@]}"
    return $?
  fi
  "${=EDITOR:-nvim}" "${selected[@]}"
}
