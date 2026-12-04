# check
alias g='git status -sb'
alias gv='git branch -vv'
alias gi='builtin cd $(git rev-parse --show-toplevel)'

# add
alias gd='git diff'
alias gds='git diff --staged'
alias gal='git add -A'
ealias ga='git add'
ealias gc='git commit -m'

# sync
alias gf='git fetch'
alias gp='git push'
alias gpf='git push --force-with-lease'
alias gm='git merge'
ealias gr='git reset'

# Run a command in each git repository under the current directory, without descending into found repos.
repo_all() {
  local dir
  local -a stack=(.)
  while (( ${#stack} )); do
    dir=$stack[1]
    shift stack
    if [[ -d "$dir/.git" || -f "$dir/.git" ]]; then
      print -r -- "== ${dir#./}"
      (builtin cd -- "$dir" && "$@") || return $?
      continue
    fi
    stack=("$dir"/[^.]*(/N) "${stack[@]}")
  done
}

gf_all() {
  repo_all git fetch --all --prune "$@"
}

g_all() {
  repo_all git status -sb "$@"
}

gm_all() {
  repo_all git merge "$@"
}

g_tcu_all() {
  repo_all ~/code/secrets/scripts/git-tcu-http.sh &&
  repo_all ~/code/secrets/scripts/git-user-email-config.sh --tcu
}

# branch
ealias gb='git branch'
ealias gco='git checkout'
alias gg='git branch -vv'
alias gs='nohup gitg > /dev/null 2>&1 &'

# log
alias git_log_custom='git log --pretty=format:"%C(yellow)%h%Creset %C(cyan)%>(14)%ad%Creset %C(magenta)%<(7)%an%Creset %C(blue)%d%Creset %C(white)%s%Creset" --abbrev=7 '
alias gld='git_log_custom --graph --date=format:"%Y-%m-%d %H:%M:%S"'
alias gl='gld --date=relative'
alias gla='gld --date=relative --all'
alias glr='gld --date=relative --all --reflog'
alias glnc='git log --no-color'
alias glt="git log --no-color --date-order --tags --simplify-by-decoration --pretty=format:'%ai %h %d' --date=format:'%Y-%m-%d %H:%M:%S' | grep --color tag"
alias glist="gl --simplify-by-decoration"
alias gln="gl --name-status"
alias gls="gl --stat"

# restore
ealias gre='git restore --source=[source] -- [path]'


# ls-files
alias glsu='git ls-files --others --exclude-standard'
alias glsi='git ls-files -oiX .gitignore'

# cleanup
alias git_kill_reflog='git reflog expire --expire-unreachable=now --all && git gc --aggressive --prune=now'

###### scripts

# ssh fetch: fetch repos with different ssh keys than the default
alias git-ssh-fetch="~/code/secrets/scripts/git-ssh-fetch.sh"

# gitpessoal: faz o repo usar as credenciais pessoais, e não as corporativas
alias git-pessoal-http="~/code/secrets/scripts/git-pessoal-http.sh"
alias git-tcu-http="~/code/secrets/scripts/git-tcu-http.sh"

# git user email config: faz o repo usar as credenciais pessoais, e não as corporativas
alias git-user-email-config="~/code/secrets/scripts/git-user-email-config.sh"

# switch git credentials
alias git-switch-cred="~/code/secrets/scripts/git-switch-credentials.sh"

# show local config
alias git-show-local-config="~/code/secrets/scripts/git-show-local-config.sh"
