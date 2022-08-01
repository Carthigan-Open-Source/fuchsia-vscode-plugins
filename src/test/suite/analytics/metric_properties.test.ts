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
    tmpPath = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-fuchsia-')).catch(e => { assert.fail('Exception ' + e); });
    realXdgDataHome = process.env['XDG_DATA_HOME'];
    process.env['XDG_DATA_HOME'] = tmpPath;
  });

  after(async function () {
    if (realXdgDataHome === undefined) {
      delete process.env['XDG_DATA_HOME'];
    } else {
      process.env['XDG_DATA_HOME'] = realXdgDataHome;
    }
    await fs.rm(tmpPath, { force: true, recursive: true }).catch(e => { assert.fail('Exception ' + e); });
  });

  describe('Non-existent property', function () {
    it('does not exist', async function () {
      assert.strictEqual(await metric_properties.exists('not-created').catch(e => { assert.fail('Exception ' + e); }), false);
    });
    it('has no value', async function () {
      assert.strictEqual(await metric_properties.get('not-created').catch(e => { assert.fail('Exception ' + e); }), undefined);
    });
    it('has no boolean value', async function () {
      assert.strictEqual(await metric_properties.getBoolean('not-created').catch(e => { assert.fail('Exception ' + e); }), undefined);
    });
    it('can be deleted as no-op', async function () {
      await metric_properties.deleteProperty('not-created').catch(e => { assert.fail('Exception ' + e); });
    });
  });

  describe('set(), exists(),  get() and deleteProperty()', function () {
    it('work as intended', async function () {
      await metric_properties.set('property', 'value').catch(e => { assert.fail('Exception ' + e); });
      assert.strictEqual(await metric_properties.exists('property').catch(e => { assert.fail('Exception ' + e); }), true);
      assert.strictEqual(await metric_properties.get('property').catch(e => { assert.fail('Exception ' + e); }), 'value');

      await metric_properties.set('property', 'new');
      assert.strictEqual(await metric_properties.get('property').catch(e => { assert.fail('Exception ' + e); }), 'new');

      await metric_properties.deleteProperty('property').catch(e => { assert.fail('Exception ' + e); });
      assert.strictEqual(await metric_properties.exists('property').catch(e => { assert.fail('Exception ' + e); }), false);
    });
  });


  describe('getBoolean() and setBoolean()', function () {
    it('work as intended', async function () {
      await metric_properties.setBoolean('true', true).catch(e => { assert.fail('Exception ' + e); });
      assert.strictEqual(await metric_properties.getBoolean('true').catch(e => { assert.fail('Exception ' + e); }), true);

      await metric_properties.setBoolean('false', false).catch(e => { assert.fail('Exception ' + e); });
      assert.strictEqual(await metric_properties.getBoolean('false').catch(e => { assert.fail('Exception ' + e); }), false);

      await metric_properties.deleteProperty('true').catch(e => { assert.fail('Exception ' + e); });
      await metric_properties.deleteProperty('false').catch(e => { assert.fail('Exception ' + e); });
    });
  });
});
