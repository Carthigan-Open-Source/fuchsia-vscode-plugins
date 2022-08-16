// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as fs from 'fs/promises';
import { describe, it, before, after } from 'mocha';
import * as os from 'os';
import * as path from 'path';
import * as process from 'process';

import * as metric_properties from '../../../analytics/metric_properties';

describe('Analytics properties', function () {
  let tmpPath: string;
  let realXdgDataHome: string | undefined;

  // Running tests in a folder independent of user's actual XDG_DATA_HOME
  before(async function () {
    tmpPath = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-fuchsia-'));
    realXdgDataHome = process.env['XDG_DATA_HOME'];
    process.env['XDG_DATA_HOME'] = tmpPath;
  });

  after(async function () {
    if (realXdgDataHome === undefined) {
      delete process.env['XDG_DATA_HOME'];
    } else {
      process.env['XDG_DATA_HOME'] = realXdgDataHome;
    }
    await fs.rm(tmpPath, { force: true, recursive: true });
  });

  describe('Non-existent property', function () {
    it('does not exist', async function () {
      assert.strictEqual(await metric_properties.exists('not-created'), false);
    });
    it('has no value', async function () {
      assert.strictEqual(await metric_properties.get('not-created'), undefined);
    });
    it('has no boolean value', async function () {
      assert.strictEqual(await metric_properties.getBoolean('not-created'), undefined);
    });
    it('can be deleted as no-op', async function () {
      await metric_properties.deleteProperty('not-created');
    });
  });

  describe('set(), exists(),  get() and deleteProperty()', function () {
    it('work as intended', async function () {
      await metric_properties.set('property', 'value');
      assert.strictEqual(await metric_properties.exists('property'), true);
      assert.strictEqual(await metric_properties.get('property'), 'value');

      await metric_properties.set('property', 'new');
      assert.strictEqual(await metric_properties.get('property'), 'new');

      await metric_properties.deleteProperty('property');
      assert.strictEqual(await metric_properties.exists('property'), false);
    });
  });


  describe('getBoolean() and setBoolean()', function () {
    it('work as intended', async function () {
      await metric_properties.setBoolean('true', true);
      assert.strictEqual(await metric_properties.getBoolean('true'), true);

      await metric_properties.setBoolean('false', false);
      assert.strictEqual(await metric_properties.getBoolean('false'), false);

      await metric_properties.deleteProperty('true');
      await metric_properties.deleteProperty('false');
    });
  });
});
