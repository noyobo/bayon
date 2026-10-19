import type { SyntaxLanguage } from '@bayon/core/fileAssociations';

/** Exact file basenames (lowercased), including leading-dot names. */
export const BASENAME_TO_LANG: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  'cmakelists.txt': 'cmake',
};

export const EXT_TO_LANG: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  wxs: 'javascript',
  sjs: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  rs: 'rust',
  py: 'python',
  pyi: 'python',
  go: 'go',
  java: 'java',
  cs: 'csharp',
  c: 'cpp',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  hh: 'cpp',
  hxx: 'cpp',
  cxx: 'cpp',
  ino: 'cpp',
  css: 'css',
  wxss: 'css',
  tyss: 'css',
  wxml: 'wxml',
  tyml: 'wxml',
  less: 'less',
  scss: 'scss',
  html: 'xml',
  htm: 'xml',
  svg: 'xml',
  xml: 'xml',
  vue: 'vue',
  svelte: 'svelte',
  astro: 'astro',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'bash',
  zsh: 'bash',
  bash: 'bash',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  sql: 'sql',
  rb: 'ruby',
  php: 'php',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  ini: 'ini',
  cfg: 'ini',
  conf: 'ini',
  toml: 'toml',
  properties: 'properties',
  cmake: 'cmake',
};

/** File types shipped by two-face 0.4.5. The string is the syntect token. */
export const SYNTECT_FILE_TYPES = new Set(
  `
.bash_aliases
.bash_completions
.bash_functions
.bash_login
.bash_logout
.bash_profile
.bash_variables
.bashrc
.coveragerc
.dockerfile
.editorconfig
.env
.env.default
.env.defaults
.env.dev
.env.development
.env.development.local
.env.dist
.env.dusk.local
.env.example
.env.local
.env.prod
.env.production
.env.production.local
.env.sample
.env.staging
.env.template
.env.test
.env.test.local
.env.testing
.envrc
.flaskenv
.git
.gitattributes
.gitconfig
.gitignore
.gitlint
.gitmodules
.gvimrc
.hgrc
.htaccess
.htgroups
.htpasswd
.mailmap
.profile
.pylintrc
.textmate_init
.vimrc
.zlogin
.zlogout
.zprofile
.zshenv
.zshrc
1
2
3
4
5
6
7
8
9
_gvimrc
_vimrc
ad
adb
adoc
adp
ads
appfile
applescript
appraisals
as
asa
asciidoc
ash
asm
asp
attributes
authorized_keys
authorized_keys2
awk
babel
bash
bat
bazel
berksfile
bib
bnsh
bnsi
brewfile
bsh
build
builder
bzl
c
c++
cabal
cakefile
capfile
cargo.lock
cc
cfc
cfg
cfm
cfml
cgi
cheffile
cjs
cl
clisp
clj
cljc
cljs
cls
cm
cmake
cmakecache.txt
cmakelists.txt
cmd
cmd-help
coffee
coffee.erb
commit_editmsg
comp
conf
conf.erb
config.ru
cp
cpp
cpuinfo
cpy
cr
cron.d
crontab
crypttab
cs
cson
css
css.erb
css.less
css.liquid
csv
csx
cts
cxx
d
dart
ddl
deliverfile
desktop
di
diff
dml
dockerfile
done.txt
dot
dpr
dtml
ebuild
eclass
edn
el
elm
emakefile
eml
env
env.example
env.sample
env.template
envvars
epp
erb
erbsql
erl
es6
escript
ex
exclude
exs
f
f03
f08
f77
f90
f95
fasl
fastcgi_params
fastfile
fcgi
fish
for
fpp
frag
fs
fsh
fshader
fsi
fstab
fsx
gemfile
gemspec
geom
git-rebase-todo
gitattributes
gitconfig
gitignore
gitlog
glsl
gnu
gnumakefile
gnuplot
go
gopkg.lock
gp
gpl
gpr
gql
gradle
graphql
graphqls
groff
groovy
group
gs
gsh
gshader
guardfile
gv
gvimrc
gvy
gyp
gypi
h
h++
h++.in
h.in
haml
hcl
help
hgrc
hh
hh.in
hosts
hpp
hpp.in
hrl
hs
htaccess
htc
htgroups
htm
htm.j2
html
html.eex
html.erb
html.j2
html.leex
html.twig
htpasswd
http
hxx
hxx.in
inc
inf
ini
inl
ipp
ipynb
irbrc
j2
java
jbuilder
jenkinsfile
jinja
jinja2
jl
jq
js
js.erb
json
jsonnet
jsp
jsx
known_hosts
known_hosts.old
kt
kts
l
lean
less
lhs
libjsonnet
libsonnet
lisp
ll
lng
log
ls
ls.erb
lsp
ltx
lua
m
mac
mailmap
mak
make
makefile
makefile.am
makefile.in
man
markdn
markdown
matlab
mboxz
mbx
md
mdown
mediawiki
meminfo
merge_msg
mesh
mime.types
mjs
mk
ml
mli
mll
mly
mm
msg
mtab
mts
mud
namelist
nasm
nginx.conf
nim
nimble
nims
ninja
nix
nsdinc
nsh
nsi
ocamlmakefile
opml
org
p
pas
passwd
patch
pb.txt
pbtxt
pc
pdm.lock
php
php3
php4
php5
php7
phps
phpt
phtml
pip
pipfile
pipfile.lock
pkgbuild
pl
plot
plt
pm
pmc
pod
podfile
podspec
poetry.lock
pp
prawn
properties
proto
proto.text
protobuf
protodevel
prototxt
ps1
psd1
psm1
pub
purs
pxd
pxd.in
pxi
pxi.in
py
py3
pyi
pyw
pyx
pyx.in
qml
qmlproject
r
rabl
rahit
rails
rake
rakefile
rantfile
rb
rbx
rcall
rchit
rd
re
reg
rego
requirements.in
requirements.txt
resolv.conf
resource
rest
rgen
rhtml
rint
rjs
rkt
rmiss
rng
robot
rprofile
rpy
rs
rss
rst
ruby.rail
rxml
s
sass
sbt
sc
scala
scanfile
scgi_params
scm
sconscript
sconstruct
script editor
scss
sh
show-nonprintable
shtml
sig
simplecov
skim
slakefile
sld
slim
sls
sml
snakefile
snapfile
sol
sql
sql.erb
ss
ssh_config
sshd_config
strace
sty
styl
stylus
sublime-build
sublime-color-scheme
sublime-commands
sublime-completions
sublime-keymap
sublime-macro
sublime-menu
sublime-mousemap
sublime-project
sublime-settings
sublime-syntax
sublime-theme
sv
svelte
svg
svh
svlt
swift
syslog
t
tab
tag_editmsg
task
tcl
tesc
tese
tex
textile
textpb
textproto
tf
tfvars
thor
thorfile
tld
tml
todo.txt
toml
troff
ts
tsv
tsx
twig
url
uv.lock
uwsgi_params
v
vagrantfile
varlink
vert
vh
vim
vimhelp
vimrc
vpy
vs
vsh
vshader
vue
vy
wgsl
wiki
wikipedia
wscript
xaml
xhtml
xhtml.j2
xml
xml.j2
xsd
xslt
yaml
yasm
yaws
yml
zig
zsh
`
    .split('\n')
    .filter(Boolean),
);

/** Include application aliases when searching the native engine's language catalog. */
export function withFileTypeAliases(languages: readonly SyntaxLanguage[]): SyntaxLanguage[] {
  return languages.map((language) => ({
    ...language,
    extensions: [
      ...new Set([
        ...language.extensions,
        ...Object.entries(EXT_TO_LANG)
          .filter(([, id]) => id === language.id)
          .map(([extension]) => extension),
      ]),
    ],
  }));
}
