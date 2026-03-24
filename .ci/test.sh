#!/usr/bin/env bash
# Copyright 2022 The Fuchsia Authors. All rights reserved.
# Use of this source code is governed by a BSD-style license that can be
# found in the LICENSE file.

# This script runs Typechecks, Lint, and Tests.

set -eo pipefail

source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
cd "${root_dir}" || exit 1

echo "=== //.ci/test.sh - Typecheck (1/3) ==="
node "${ci_dir}/ci-tsc.mjs" 2>&1 | tee "${TYPECHECK_LOG_OUTPUT:-/dev/null}"

echo "=== //.ci/test.sh - Lint (2/3) ==="
lint_status=0
{
  npm run --silent lint -- "--format=${ci_dir}/eslint-formatter.js" 2>&1 1>&3 \
    | tee "${LINT_LOG_OUTPUT:-/dev/null}"
} 3>"${LINT_XML_OUTPUT:-/dev/null}" || lint_status=$?

echo "=== //.ci/test.sh - Test (3/3) ==="
xvfb-run -a timeout -k 1m 5m npm run test:ci 2>&1 | tee "${TEST_LOG_OUTPUT:-/dev/null}"

# Lint failures are deferred to allow both lint and test results in be seen in a single CI run.
if [[ "${lint_status}" -ne 0 ]]; then
  echo "(failed on lints)"
  exit "${lint_status}"
fi

echo "=== //.ci/test.sh - Presubmits Passed ==="
