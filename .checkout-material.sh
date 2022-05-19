#!/usr/bin/env bash

set -eo pipefail

function log() {
  echo "$@" >&2
}


proj_dir=$(npm prefix)
log "project directory is ${proj_dir?-"whoopsies we couldn't find a project directory"}..."

config=${proj_dir}/third_party/.material-design-icons-config.json
release=$(jq ".release" -r < ${config})

tmp_dir=$(mktemp -d --tmpdir "material-icons-sparse-XXXXX")
log "working in ${tmp_dir}..."
cd ${tmp_dir?-"whoopsies, couldn't provision a temporary directory"}

log "downloading & unzipping zip of google/material-design-icons@${release} from GitHub..."
wget https://github.com/google/material-design-icons/archive/refs/tags/4.0.0.zip
# NB(sollyross): the archive and git repo have like a bajillion
# files, so it's better to be *incredibly* specific with what we want
# we always need the license too
unzip ${release}.zip $(jq ".files[] | "'"'"material-design-icons-${release}"'/"'" + ." -r < ${config}) material-design-icons-${release}/LICENSE
cd material-design-icons-${release}

out_path=${proj_dir}/third_party/material-design-icons

jq ".files[]" -r < ${config} | while read -r in_file; do
  log "copying ${in_file} to ${out_path}"
  base_dir=$(dirname -- ${in_file})
  mkdir -p ${out_path}/${base_dir}
  cp ${in_file} ${out_path}/${in_file}
done
cp LICENSE ${out_path}/LICENSE

log "removing ${tmp_dir}..."
rm -rf ${tmp_dir?-"no temp dir, was checking to be extra safe"}

log "...done!"
