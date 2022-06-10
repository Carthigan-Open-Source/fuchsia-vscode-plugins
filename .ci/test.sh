#!/usr/bin/env bash

# Copyright 2022 The Fuchsia Authors. All rights reserved.
# Use of this source code is governed by a BSD-style license that can be
# found in the LICENSE file.


set -eo pipefail

ci_dir="$(dirname -- "${BASH_SOURCE[0]}")"
source ${ci_dir:?unable to figure out script dir}/common.sh
cd ${root_dir:?unable to find root dir}

# run tests & lints

# run tests & lint separately for better output
echo "running lints..." >&2
# run this, but continue on because we almost never want to stop from running
# the tests if we fail lints
npm run --silent lint -- --format=junit >${LINT_XML_OUTPUT} 2>${LINT_LOG_OUTPUT} || true

echo "running node tests..." >&2
xvfb-run -a npm run test:ci &>${TEST_LOG_OUTPUT}

# ensure that we're packaged
echo "ensuring that we can build final VSCode plugin package..." >&2

# pre-write, assuming we fail
cat >${PACKAGE_XML_OUTPUT} <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="" tests="1" failures="1" errors="0" time="0">
    <testsuite name="vsce" tests="1" failures="1" errors="0" time="0">
        <testcase name="vsce package" status="run" time="0">
            <failure message="unable to build vsix file, see test logs"/>
        </testcase>
    </testsuite>
</testsuites>
EOF

# run the test
npx vsce package --baseContentUrl https://fuchsia.googlesource.com/vscode-plugins/+/refs/heads/main/ --out ${PLUGIN_OUT} &>${PACKAGE_LOG_OUTPUT}

# write success output if we passed!
cat >${PACKAGE_XML_OUTPUT} <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="" tests="1" failures="0" errors="0" time="0">
    <testsuite name="vsce" tests="1" failures="0" errors="0" time="0">
        <testcase name="vsce package" status="run" time="0"/>
    </testsuite>
</testsuites>
EOF

echo "...done testing!" >&2
