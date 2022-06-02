// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as path from 'path';
import * as Mocha from 'mocha';
import * as glob from 'glob';

/**
 * Add all the tests that are in the given root directory and the subdirectories one level down.
 * Tests have the ending '.test.js'.
 * @param mocha test suite.
 * @param root test directory.
 * @returns void promise
 */
function addTests(mocha: Mocha, root: string): Promise<void> {
  return new Promise((resolve, reject) => {
    glob('**/**.test.js', { cwd: root }, (err, files) => {
      if (err) {
        return reject(err);
      }

      // Add files to the test suite
      files.forEach(f => mocha.addFile(path.resolve(root, f)));

      resolve();
    });
  });
}

/**
 * Gather the tests from the test root directories, and run them.
 * @returns void promise.
 */
export async function run(): Promise<void> {
  // Create the mocha test
  const mocha = new Mocha({
    ui: 'tdd',
    color: true
  });
  if (!!process.env.TEST_XML_OUTPUT) {
    // on CI, output XUnit so that we can read things in nicely
    mocha.reporter('xunit', { output: process.env.TEST_XML_OUTPUT });
  }

  const testsRoot = path.resolve(__dirname, '..');

  await addTests(mocha, testsRoot);
  await addTests(mocha, path.resolve(testsRoot, '../../webviews/'));

  return new Promise((c, e) => {
    try {
      // Run the mocha test
      mocha.run(failures => {
        if (failures > 0) {
          e(Error(`${failures} tests failed.`));
        } else {
          c();
        }
      });
    } catch (err) {
      console.error(err);
      e(err);
    }
  });
}
