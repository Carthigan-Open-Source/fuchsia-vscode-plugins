// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as fs from 'fs/promises';
import { afterEach, beforeEach, describe, it } from 'mocha';
import * as os from 'os';
import * as path from 'path';
import * as process from 'process';

import * as metric_properties from '../../../analytics/metric_properties';

describe('Analytics properties', function () {
  let tmpPath: string;
  let realXdgDataHome: string | undefined;

  // Running tests in a folder independent of user's actual XDG_DATA_HOME
  beforeEach(async function () {
    tmpPath = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-fuchsia-'));
    realXdgDataHome = process.env['XDG_DATA_HOME'];
    process.env['XDG_DATA_HOME'] = tmpPath;
  });

  afterEach(async function () {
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

describe('Analytics property storage migration', function () {
  let tmpPath: string;
  let realXdgDataHome: string | undefined;
  let realHome: string | undefined;
  let oldMetricDirectory: string;
  let newMetricDirectory: string;

  // node.js has deprecated fs.exists, reimplement it using fs.access here
  const fsExists = async function (path: string): Promise<boolean> {
    try {
      await fs.access(path);
      return true;
    } catch (err) {
      return false;
    }
  };

  const fsIsSymlink = async function (path: string): Promise<boolean> {
    return (await fs.lstat(path)).isSymbolicLink();
  };

  // Running tests in a folder independent of user's actual XDG_DATA_HOME and HOME
  beforeEach(async function () {
    tmpPath = await fs.mkdtemp(path.join(os.tmpdir(), 'vscode-fuchsia-'));
    realHome = process.env['HOME'];
    assert.notStrictEqual(realHome, undefined);
    realXdgDataHome = process.env['XDG_DATA_HOME'];
    process.env['HOME'] = tmpPath;
    delete process.env['XDG_DATA_HOME'];

    oldMetricDirectory = path.join(tmpPath, '.fuchsia', 'metrics');
    if (os.platform() === 'darwin') {
      newMetricDirectory =
        path.join(tmpPath, 'Library', 'Application Support', 'Fuchsia', 'metrics');
    } else {
      newMetricDirectory = path.join(tmpPath, '.local', 'share', 'Fuchsia', 'metrics');
    }
    assert.strictEqual(await fsExists(oldMetricDirectory), false);
    assert.strictEqual(await fsExists(newMetricDirectory), false);
  });

  afterEach(async function () {
    process.env['HOME'] = realHome;
    if (realXdgDataHome !== undefined) {
      process.env['XDG_DATA_HOME'] = realXdgDataHome;
    }
    await fs.rm(tmpPath, { force: true, recursive: true });
  });


  it('do nothing when there are neither old or new directories', async function () {
    await metric_properties.migrateMetricDirectory();
    assert.strictEqual(await fsExists(oldMetricDirectory), false);
    assert.strictEqual(await fsExists(newMetricDirectory), false);

    await metric_properties.set('property', 'value');
    assert.strictEqual(await fsExists(oldMetricDirectory), false);
    assert.strictEqual(await fsExists(newMetricDirectory), true);
  });

  it('do nothing when there is already new directory', async function () {
    await fs.mkdir(newMetricDirectory, { recursive: true, mode: 0o700 });
    await metric_properties.migrateMetricDirectory();
    assert.strictEqual(await fsExists(oldMetricDirectory), false);
    assert.strictEqual(await fsExists(newMetricDirectory), true);
  });

  it('do the migration when there is only the old directory', async function () {
    await fs.mkdir(oldMetricDirectory, { recursive: true, mode: 0o700 });
    await metric_properties.migrateMetricDirectory();
    assert.strictEqual(await fsExists(newMetricDirectory), true);
    assert.strictEqual(await fsIsSymlink(oldMetricDirectory), true);
  });

  it('do nothing when there are both old and new directory', async function () {
    await fs.mkdir(oldMetricDirectory, { recursive: true, mode: 0o700 });
    await fs.mkdir(newMetricDirectory, { recursive: true, mode: 0o700 });
    await metric_properties.migrateMetricDirectory();
    assert.strictEqual(await fsExists(newMetricDirectory), true);
    assert.strictEqual(await fsExists(oldMetricDirectory), true);
    assert.strictEqual(await fsIsSymlink(oldMetricDirectory), false);
  });
});
