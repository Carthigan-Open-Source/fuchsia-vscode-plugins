// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import assert from 'assert'; // not esm
import glob from 'glob'; // not esm
import * as path from 'path';
import * as vscode from 'vscode';
import { exec } from 'child_process';
import { describe, it } from 'mocha';

/**
 * Find all snap tests
 * @returns string array promise
 */
function findSnapTests(): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const snapRoot = path.join(vscode.workspace.workspaceFolders![0].uri.path, 'snap');
    glob('**/**.test.**', { cwd: snapRoot }, (err, files) => {
      if (err) {
        reject(err);
      }
      resolve(files.map(f => path.resolve(snapRoot, f)));
    });
  });
}

/**
 * Run snap test. Raise exception with stdout embedded if error.
 * @returns void
 */
function runSnapTest(fileName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    exec(`npx vscode-tmgrammar-snap '${fileName}'`, (err, stdout, stderr) => {
      if (err) {
        assert.fail(stdout);
      }
      resolve();
    });
  });
}

// Dynamically create syntax tests
let syntaxTests = findSnapTests().then(tests => {
  const SYNTAX_EXTENSIONS = ['fidl'];
  SYNTAX_EXTENSIONS.forEach(function (extension) {
    describe(extension + ' snap tests', function () {
      const TESTS = tests.filter(f => f.endsWith(extension));
      TESTS.forEach(function (fileName) {
        it(fileName + ' run successfully.', async () => {
          await runSnapTest(fileName);
        });
      });
    });
  });
});

describe('Syntax test creation', function () {
  // Note: Force mocha to wait for dynamically generating tests.
  it('Wait for syntax test creation', async () => {
    await syntaxTests;
  });
});
