# Enable Powerlevel10k instant prompt. Should stay close to the top of ~/.zshrc.
# Initialization code that may require console input (password prompts, [y/n]
# confirmations, etc.) must go above this block; everything else may go below.
if [[ -r "${XDG_CACHE_HOME:-$HOME/.cache}/p10k-instant-prompt-${(%):-%n}.zsh" ]]; then
  source "${XDG_CACHE_HOME:-$HOME/.cache}/p10k-instant-prompt-${(%):-%n}.zsh"
fi

# If you come from bash you might have to change your $PATH.
export PATH=$HOME/bin:$HOME/.local/bin:/usr/local/bin:$PATH

alias lg=lazygit
alias yz=yazi
alias copilot='copilot --allow-all'

z() { zed-nightly "${@:-.}" }


# Path to your Oh My Zsh installation.
export ZSH="$HOME/.oh-my-zsh"

# Set name of the theme to load --- if set to "random", it will
# load a random theme each time Oh My Zsh is loaded, in which case,
# to know which specific one was loaded, run: echo $RANDOM_THEME
# See https://github.com/ohmyzsh/ohmyzsh/wiki/Themes
ZSH_THEME="powerlevel10k/powerlevel10k"

# Set list of themes to pick from when loading at random
# Setting this variable when ZSH_THEME=random will cause zsh to load
# a theme from this variable instead of looking in $ZSH/themes/
# If set to an empty array, this variable will have no effect.
# ZSH_THEME_RANDOM_CANDIDATES=( "robbyrussell" "agnoster" )

# Uncomment the following line to use case-sensitive completion.
# CASE_SENSITIVE="true"

# Uncomment the following line to use hyphen-insensitive completion.
# Case-sensitive completion must be off. _ and - will be interchangeable.
# HYPHEN_INSENSITIVE="true"

# Uncomment one of the following lines to change the auto-update behavior
# zstyle ':omz:update' mode disabled  # disable automatic updates
# zstyle ':omz:update' mode auto      # update automatically without asking
# zstyle ':omz:update' mode reminder  # just remind me to update when it's time

# Uncomment the following line to change how often to auto-update (in days).
# zstyle ':omz:update' frequency 13

# Uncomment the following line if pasting URLs and other text is messed up.
# DISABLE_MAGIC_FUNCTIONS="true"

# Uncomment the following line to disable colors in ls.
# DISABLE_LS_COLORS="true"

# Uncomment the following line to disable auto-setting terminal title.
# DISABLE_AUTO_TITLE="true"

# Uncomment the following line to enable command auto-correction.
# ENABLE_CORRECTION="true"

# Uncomment the following line to display red dots whilst waiting for completion.
# You can also set it to another string to have that shown instead of the default red dots.
# e.g. COMPLETION_WAITING_DOTS="%F{yellow}waiting...%f"
# Caution: this setting can cause issues with multiline prompts in zsh < 5.7.1 (see #5765)
# COMPLETION_WAITING_DOTS="true"

# Uncomment the following line if you want to disable marking untracked files
# under VCS as dirty. This makes repository status check for large repositories
# much, much faster.
# DISABLE_UNTRACKED_FILES_DIRTY="true"

# Uncomment the following line if you want to change the command execution time
# stamp shown in the history command output.
# You can set one of the optional three formats:
# "mm/dd/yyyy"|"dd.mm.yyyy"|"yyyy-mm-dd"
# or set a custom format using the strftime function format specifications,
# see 'man strftime' for details.
# HIST_STAMPS="mm/dd/yyyy"

# Would you like to use another custom folder than $ZSH/custom?
# ZSH_CUSTOM=/path/to/new-custom-folder

# Which plugins would you like to load?
# Standard plugins can be found in $ZSH/plugins/
# Custom plugins may be added to $ZSH_CUSTOM/plugins/
# Example format: plugins=(rails git textmate ruby lighthouse)
# Add wisely, as too many plugins slow down shell startup.
plugins=(git zsh-syntax-highlighting zsh-autosuggestions)

source $ZSH/oh-my-zsh.sh

compdef _files z

# User configuration

# export MANPATH="/usr/local/man:$MANPATH"

# You may need to manually set your language environment
# export LANG=en_US.UTF-8

# Preferred editor for local and remote sessions
# if [[ -n $SSH_CONNECTION ]]; then
#   export EDITOR='vim'
# else
#   export EDITOR='nvim'
# fi

# Compilation flags
# export ARCHFLAGS="-arch $(uname -m)"

# Set personal aliases, overriding those provided by Oh My Zsh libs,
# plugins, and themes. Aliases can be placed here, though Oh My Zsh
# users are encouraged to define aliases within a top-level file in
# the $ZSH_CUSTOM folder, with .zsh extension. Examples:
# - $ZSH_CUSTOM/aliases.zsh
# - $ZSH_CUSTOM/macos.zsh
# For a full list of active aliases, run `alias`.
#
# Example aliases
# alias zshconfig="mate ~/.zshrc"
# alias ohmyzsh="mate ~/.oh-my-zsh"

# To customize prompt, run `p10k configure` or edit ~/.p10k.zsh.
[[ ! -f ~/.p10k.zsh ]] || source ~/.p10k.zsh

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion

# --- Azure VPN cert fix (skill: azure-vpn-cert-fix), added 2026-06-19 ---
alias vpncheck='/home/austin/.agents/skills/azure-vpn-cert-fix/scripts/diagnose.sh'    # read-only: which pinned roots are missing
alias vpnfix='/home/austin/.agents/skills/azure-vpn-cert-fix/scripts/restore-roots.sh' # restore missing pinned roots (asks sudo)

# --- fzf keybindings + completion (Alt+C cd, Ctrl+T files, Ctrl+R history) ---
source /usr/share/doc/fzf/examples/key-bindings.zsh
source /usr/share/doc/fzf/examples/completion.zsh

# --- zoxide (smart cd: j <dir>, ji for fuzzy; z stays = zed-nightly) ---
eval "$(zoxide init zsh --cmd j)"

# --- treehouse: cd into a pooled worktree by its `treehouse status` index ---
# thcd <index>  -> cd into that worktree; thcd (no arg) -> fzf-pick one.
thcd() {
  emulate -L zsh
  local status_out line wt
  status_out=$(treehouse status 2>&1) || { print -u2 -- "$status_out"; return 1 }
  if [[ -z "$1" ]]; then
    if (( $+commands[fzf] )); then
      line=$(print -r -- "$status_out" | fzf --height 40% --reverse --prompt='treehouse> ') || return
    else
      print -r -- "$status_out"; print -u2 -- "usage: thcd <index>"; return 1
    fi
  else
    line=$(print -r -- "$status_out" | awk -v i="$1" '$1==i {print; exit}')
    [[ -n "$line" ]] || { print -u2 -- "thcd: no worktree with index $1"; return 1 }
  fi
  wt=$(print -r -- "$line" | awk '{print $3}')
  wt=${wt/#\~/$HOME}
  cd -- "$wt"
}
_thcd() {
  local -a idx
  idx=(${(f)"$(treehouse status 2>/dev/null | awk '$1 ~ /^[0-9]+$/ {print $1\":\"$2}')"})
  _describe 'worktree' idx
}
compdef _thcd thcd

# Render an image inline via sixel (WezTerm + tmux 3.4; Kitty/iTerm2 fail as passthrough is off)
img() { chafa -f sixels "$@"; }

# herdr-core brings a lost terminal (reboot, core restart) back as a fresh shell with its labels.
# If Claude was cut off there, resume it from the first precmd. A zle line-init hook would stop
# p10k's instant prompt from showing the cursor it hid, so every herdr terminal had no cursor.
# At boot this can run while p10k's instant prompt still captures output. Claude then sees no tty,
# runs as print mode and exits, so it must wait for a real terminal. The next precmd only comes
# after a keypress, so retry from TMOUT's alarm (it fires while zle idles) for up to 30 s.
# The label stays until a deliberate quit clears it (claude/hooks/herdr-session-end.sh).
_herdr_resume_tries=0
_herdr_resume_precmd() {
  if [[ ! -t 0 || ! -t 1 ]]; then
    (( ++_herdr_resume_tries <= 30 )) && { TMOUT=1; TRAPALRM() { zle -I; _herdr_resume_precmd }; return }
  fi
  TMOUT=0
  unfunction TRAPALRM 2>/dev/null
  add-zsh-hook -d precmd _herdr_resume_precmd
  [[ -t 0 && -t 1 ]] || return
  (( $+commands[hc] && $+commands[jq] && $+commands[claude] )) || return
  local info session
  info=$(hc get "$HC_TERMINAL_ID" --json 2>/dev/null) || return
  [[ $(jq -r .pid <<<"$info") == $$ ]] || return
  session=$(jq -r '.labels["claude.session"] // empty' <<<"$info")
  [[ -n $session ]] || return
  print -s "claude --resume $session"
  claude --resume "$session"
}
if [[ -o interactive && -n $HC_TERMINAL_ID ]]; then
  autoload -Uz add-zsh-hook
  add-zsh-hook precmd _herdr_resume_precmd
fi

