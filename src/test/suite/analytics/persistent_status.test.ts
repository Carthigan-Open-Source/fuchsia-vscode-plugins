// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as fs from 'fs/promises';
import { after, before, describe, it } from 'mocha';
import * as os from 'os';
import * as path from 'path';
import * as process from 'process';

import * as MetricProperties from '../../../analytics/metric_properties';
import * as PersistentStatus from '../../../analytics/persistent_status';

const uuidv4Validator = /^[0-9A-F]{8}-[0-9A-F]{4}-[4][0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i;

describe('Analytics persistent status', function () {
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

  it('works as intended', async function () {

    assert.strictEqual(await PersistentStatus.external.isFirstLaunchOfFirstTool(), true);

    await PersistentStatus.external.enable();
    assert.strictEqual(await PersistentStatus.external.isEnabled(), true);
    assert.strictEqual(await PersistentStatus.external.isFirstLaunchOfFirstTool(), false);
    assert.strictEqual(await MetricProperties.exists('uuid'), true);
    assert.strictEqual(uuidv4Validator.test(await PersistentStatus.getUuid() ?? ''), true);

    await PersistentStatus.external.disable();
    assert.strictEqual(await PersistentStatus.external.isEnabled(), false);
    assert.strictEqual(await PersistentStatus.external.isFirstLaunchOfFirstTool(), false);
    assert.strictEqual(await MetricProperties.exists('uuid'), false);

    assert.strictEqual(await PersistentStatus.external.isFirstDirectLaunch(), true);
    await PersistentStatus.external.markAsDirectlyLaunched();
    assert.strictEqual(await PersistentStatus.external.isFirstDirectLaunch(), false);
  });
});
