set nu
inoremap jk <Esc>
set ts=4 sw=4
filetype plugin on
syntax on

" ctrl-o / ctrl-i act like a stack: jumping after going back drops the forward entries
set jumpoptions=stack
