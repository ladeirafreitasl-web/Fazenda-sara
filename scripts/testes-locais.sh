#!/usr/bin/env bash
# Ambiente descartável das etapas 09.1-C a 09.1-E. Não instala serviços no sistema nem inicia o banco da aplicação.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -sm)" != "Linux x86_64" || "$(id -u)" == 0 ]]; then
  echo 'Use Linux x86_64 (Debian 13) com usuário comum.' >&2
  exit 1
fi
root="$PWD/.npm-cache/local"
mkdir -p "$root"
fetch() {
  local dest="$root/$1"
  if [[ ! -f "$dest" ]]; then
    curl --fail --location --silent --show-error --proto '=https' --retry 2 "$2" -o "$dest.part"
    echo "$3  $dest.part" | sha256sum -c -
    mv "$dest.part" "$dest"
  fi
  echo "$3  $dest" | sha256sum -c -
}
fetch pg.deb https://deb.debian.org/debian/pool/main/p/postgresql-17/postgresql-17_17.12-0+deb13u1_amd64.deb 72443dcedfa0bdfa79dafdf414c18498b89929eeee1555e987c87154f3082fea
fetch auth.tar.xz https://github.com/supabase/auth/releases/download/v2.199.0/auth-v2.199.0-amd64.tar.xz 056ed85d91c2077746fbf639e19ffdd557460c561139dada217f9560606d6852
fetch rest.tar.xz https://github.com/PostgREST/postgrest/releases/download/v16.8/postgrest-v16.8-linux-static-x86-64.tar.xz b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac
export VDA_PG_BIN="$root/pg/usr/lib/postgresql/17/bin"
export VDA_AUTH_BIN="$root/auth"
export VDA_REST_BIN="$root/postgrest"
[[ -x "$VDA_PG_BIN/postgres" ]] || dpkg-deb -x "$root/pg.deb" "$root/pg"
[[ -x "$VDA_AUTH_BIN" ]] || tar -C "$root" -xf "$root/auth.tar.xz" auth
[[ -x "$VDA_REST_BIN" ]] || tar -C "$root" -xf "$root/rest.tar.xz" postgrest
"$VDA_PG_BIN/postgres" --version
"$VDA_REST_BIN" --version
unset VDA_UPDATE VDA_BROWSER VDA_PAIR
export VDA_SCREENSHOTS=0
case "${1:-todos}" in
  preparar) ;;
  postgres) npm run test:postgres ;;
  coletiva) VDA_PAIR=groups npm run test:live ;;
  atualizar-e) VDA_UPDATE=09.1-E VDA_BROWSER=1 npm run test:live ;;
  lotes) VDA_PAIR=lots npm run test:live ;;
  dupla) VDA_PAIR=1 npm run test:live ;;
  campo) VDA_BROWSER=1 npm run test:live ;;
  atualizar-d) VDA_UPDATE=09.1-D VDA_BROWSER=1 npm run test:live ;;
  atualizar) VDA_UPDATE=09.1-C VDA_BROWSER=1 npm run test:live ;;
  todos)
    npm run test:postgres
    VDA_PAIR=1 npm run test:live
    VDA_PAIR=lots npm run test:live
    VDA_PAIR=groups npm run test:live
    VDA_BROWSER=1 npm run test:live
    VDA_UPDATE=09.1-C VDA_BROWSER=1 npm run test:live
    VDA_UPDATE=09.1-D VDA_BROWSER=1 npm run test:live
    VDA_UPDATE=09.1-E VDA_BROWSER=1 npm run test:live
    ;;
  *) echo 'Opções: preparar, postgres, lotes, dupla, campo, atualizar, atualizar-d, coletiva, atualizar-e ou todos.' >&2; exit 2 ;;
esac
