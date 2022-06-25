#!/usr/bin/env bash

# Copyright 2022 The Fuchsia Authors. All rights reserved.
# Use of this source code is governed by a BSD-style license that can be
# found in the LICENSE file.

set -eo pipefail

echo "figuring out common paths and such..." >&2
export ci_dir="$(realpath $(dirname -- "${BASH_SOURCE[0]}"))"
export root_dir=${ci_dir:?could not figure out script dir}/../

node_version="${NODE_VERSION:-17.9.0}"

export PATH="${root_dir}/prebuilt/nodejs/bin/:${PATH}"

ensure-node() {
  echo "installing node ${node_version}..." >&2
  # TODO(sollyross): we probably just want to pull this from an internal
  # cache or CIPD, but this is fine for now

  [[ -d ${root_dir}/prebuilt ]] || mkdir ${root_dir}/prebuilt

  # subshell to not clobber our current path
  (
    cd ${root_dir}/prebuilt
    wget --no-verbose https://nodejs.org/dist/v${node_version}/node-v${node_version}-linux-x64.tar.xz
    tar -xJf node-v${node_version}-linux-x64.tar.xz

    # rename to make the rest of our script easier
    mv node-v${node_version}-linux-x64 nodejs
  )
}

setup-python() {
  # Re-install python and set default version.
  pyenv uninstall -f $1
  pyenv install $1
  pyenv global $1

  echo "Using python version:"
  python --version
}

ensure-all() {
  ensure-node
  setup-python "3.6.1"

  if [[ -n "${ON_CI:-""}" ]]; then
    echo "installing testing OS deps..." >&2
    # these are required by vscode itself, plus xvfb for for running vscode headless
    # xvfb should already be installed but better to be clear that we need it.
    sudo apt-get install -y \
    libnss3 libatk1.0 libatk-bridge2.0 libdrm2 \
    libgtk-3-0 libpango-1.0 libcairo2 libgdk-pixbuf2.0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
    libgbm1 libxkbcommon0 libasound2 xvfb
  fi
}
