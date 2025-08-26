// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

/* eslint-disable @typescript-eslint/naming-convention */

import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox } from 'sinon';

import { Ffx, FfxEventType, FuchsiaDevice } from '../../ffx';
import * as logger from '../../logger';

import { MockedCommandInvocation, StubbedSpawn, noTimeout, setupMockFfx } from './utils';

describe('FuchsiaDevice', function() {
  describe('#constructor()', function() {
    it('creates an instance of FuchsiaDevice from the json returned from ffx target list',
      function() {
        const data = {
          'nodename': 'test-device',
          // eslint-disable-next-line @typescript-eslint/naming-convention
          'rcs_state': 'Y',
          'serial': '<unknown>',
          // eslint-disable-next-line @typescript-eslint/naming-convention
          'target_type': 'workstation.qemu-x64',
          // eslint-disable-next-line @typescript-eslint/naming-convention
          'target_state': 'Product',
          'addresses': ['fe80::3bee:1d4:e205:777e%brqemu', '172.1.1.1']
        };

        let device = new FuchsiaDevice(data);
        assert.strictEqual(device.nodeName, data['nodename']);
        assert.strictEqual(device.connected, data['rcs_state'] === 'Y');
        assert.strictEqual(device.serial, data['serial']);
        assert.strictEqual(device.targetType, data['target_type']);
        assert.strictEqual(device.targetState, data['target_state']);
        let testAddresses = data['addresses'];
        let actualAddresses = device.addresses;
        for (let i in testAddresses) {
          assert.strictEqual(testAddresses[i], actualAddresses[i]);
        }
      });
  });
});

describe('Ffx', function() {
  const sandbox = createSandbox();
  const TEST_FFX = '/path/to/ffx';
  const TEST_CWD = '/path/to/workspace';
  let stubbedSpawn: StubbedSpawn;

  this.beforeEach(function() {
    stubbedSpawn = new StubbedSpawn(sandbox);
    const log = vscode.window.createOutputChannel('tool_finder.test', { log: true });
    logger.initLogger(log);
  });

  this.afterEach(function() {
    sandbox.restore();
  });

  const SAMPLE_DEVICE = new FuchsiaDevice({
    'nodename': 'sample-device',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    'rcs_state': 'Y',
    'serial': 'serial-54321',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    'target_type': 'sample-product',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    'target_state': 'Product',
    'addresses': ['fe80::f76b:3c1e:a01c:0851%en12'],
    // eslint-disable-next-line @typescript-eslint/naming-convention
    'is_default': false
  });

  const mockFfx = (...ffxInvocations: MockedCommandInvocation[]) => setupMockFfx(
    stubbedSpawn,
    TEST_CWD,
    TEST_FFX,
    ffxInvocations,
  );

  describe('#constructor', function() {
    it('creates an instance of ffx', function() {
      new Ffx(TEST_CWD, TEST_FFX);
    });
  });

  describe('#rebootTarget', function() {
    it('calls ffx target reboot for the default device successfully', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'reboot'],
          'output': 'restarted sample-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.rebootTarget();
      assert.strictEqual(stdout, 'restarted sample-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Preserves default target at a connected state.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('does not call ffx target reboot without a target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx();

      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const errorMessage = 'Unable to resolve the default target for ffx command: target,reboot';
      await assert.rejects(() => ffx.rebootTarget(), new Error(errorMessage));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target reboot the specified device', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'test-device', 'target', 'reboot'],
          'output': 'restarted test-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const device = new FuchsiaDevice({ 'nodename': 'test-device' });
      const stdout = await ffx.rebootTarget(device);
      assert.strictEqual(stdout, 'restarted test-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Preserves default target at a connected state.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('fails when the reboot command fails to issue', async function() {
      const errorMessage = 'Cannot reboot device';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'reboot'],
          'output': new Error(errorMessage),
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.rebootTarget(),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('handles target list errors', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'reboot'],
          'output': 'restarted sample-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': new Error('sample error'),
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.rebootTarget();
      assert.strictEqual(stdout, 'restarted sample-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Preserves default target at a connected state.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('fails when device does not reconnect', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'reboot'],
          'output': 'restarted sample-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'N'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.rebootTarget(SAMPLE_DEVICE, .19),
        new Error('Target "sample-device" failed to come online within 0.19 seconds.'),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Preserve previous device at a disconnected state.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, false);
    });
  });

  describe('#startEmulator', function() {
    it('calls ffx emu start with the default emulator name and updates default target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'start', '--name', 'fuchsia-emulator'],
          'output': 'started fuchsia-emulator',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y', 'is_default': true},
            {'nodename': 'fuchsia-emulator', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.startEmulator(false /* headless */);
      assert.strictEqual(stdout, 'started fuchsia-emulator');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Side effect: new default target.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'fuchsia-emulator');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('calls ffx emu start headless with a specified emulator name and updates default target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'start', '--name', 'fuchsia-emulator2', '--headless'],
          'output': 'started fuchsia-emulator2',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y', 'is_default': true},
            {'nodename': 'fuchsia-emulator2', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.startEmulator(true, 'fuchsia-emulator2');
      assert.strictEqual(stdout, 'started fuchsia-emulator2');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Side effect: new default target.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'fuchsia-emulator2');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('handles emu start failures', async function() {
      const errorMessage = 'Cannot start the emulator';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'start', '--name', 'fuchsia-emulator'],
          'output': new Error(errorMessage),
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.startEmulator(false),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // No default target change side effect.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });
  });

  describe('#stopEmulator', function() {
    it('calls ffx emu stop for the default emulator name', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'stop', 'fuchsia-emulator'],
          'output': 'stopped fuchsia-emulator',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'test-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.stopEmulator();
      assert.strictEqual(stdout, 'stopped fuchsia-emulator');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // No default target change side effect.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, false);
    });

    it('calls ffx emu stop with a specified emulator name', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'stop', 'fuchsia-emulator2'],
          'output': 'stopped fuchsia-emulator2',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y', 'is_default': true},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.stopEmulator('fuchsia-emulator2');
      assert.strictEqual(stdout, 'stopped fuchsia-emulator2');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // No default target change side effect.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, false);
    });

    it('switches to a new default target if the emulator default is stopped', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'stop', 'sample-device'],
          'output': 'stopped sample-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'new-default-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.stopEmulator('sample-device');
      assert.strictEqual(stdout, 'stopped sample-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Side effect: new default target.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'new-default-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('fails and refreshes target status but does not switch default target', async function() {
      const errorMessage = 'Cannot stop the emulator';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['emu', 'stop', 'fuchsia-emulator'],
          'output': new Error(errorMessage),
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y', 'is_default': true},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.stopEmulator(),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // No default target change side effect.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, false);
    });
  });

  describe('#poweroffTarget', function() {
    it('calls ffx target off for the default device successfully', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'off'],
          'output': 'powered off sample-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'test-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.poweroffTarget();
      assert.strictEqual(stdout, 'powered off sample-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Switches to an alternate target.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'test-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('does not call ffx target off without a target', async function() {
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const errorMessage = 'Unable to resolve the default target for ffx command: target,off';
      const {actualInvocations, expectedInvocations} = mockFfx();
      await assert.rejects(() => ffx.poweroffTarget(), new Error(errorMessage));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target off the specified device', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'test-device', 'target', 'off'],
          'output': 'powered off test-device',
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'Y'},
            {'nodename': 'default-device', 'rcs_state': 'Y', 'is_default': true},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const device = new FuchsiaDevice({ 'nodename': 'test-device' });
      const stdout = await ffx.poweroffTarget(device);
      assert.strictEqual(stdout, 'powered off test-device');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);

      // Stays attached to sample-device.
      assert.strictEqual(ffx.targetDevice?.nodeName, 'sample-device');
      assert.strictEqual(ffx.targetDevice?.connected, true);
    });

    it('fails when target off command fails to issue', async function() {
      const errorMessage = 'Cannot power off the device';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'off'],
          'output': new Error(errorMessage),
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.poweroffTarget(),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });

  describe('#waitForTarget', function() {
    it('calls ffx target list repeatedly on the specified device', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'Y'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      // Initialize base state; `test-device` is not connected.
      const testDevice = (await ffx.refreshTargets())['test-device'];
      assert.strictEqual(ffx.targetDevice?.nodeName, 'default-device');
      assert.strictEqual(testDevice?.connected, false);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 1));

      // Wait for `test-device` to be available.
      const testDevice2 = await ffx.waitForTarget(testDevice);
      assert.strictEqual(testDevice2.nodeName, 'test-device');
      assert.strictEqual(testDevice2.connected, true);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('throws when ffx target wait times out', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'default-device', 'rcs_state': 'Y'},
            {'nodename': 'test-device', 'rcs_state': 'N'},
          ],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      // Initialize base state; `test-device` is not connected.
      const testDevice = (await ffx.refreshTargets())['test-device'];
      assert.strictEqual(ffx.targetDevice?.nodeName, 'default-device');
      assert.strictEqual(testDevice?.connected, false);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 1));

      // Wait for `test-device` to be available.
      await assert.rejects(
        () => ffx.waitForTarget(testDevice, .19),
        new Error('Target "test-device" failed to come online within 0.19 seconds.'),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });


  describe('#showTarget', function() {
    it('calls ffx target show for the default device successfully', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'show'],
          'output': 'TARGET_SHOW_SENTINAL',
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const stdout = await ffx.showTarget();
      assert.strictEqual(stdout, 'TARGET_SHOW_SENTINAL');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target show for the default device and fails', async function() {
      const errorMessage = 'Cannot show device';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'show'],
          'output': new Error(errorMessage),
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.showTarget(),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('does not call ffx target show without a target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx();
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const errorMessage = 'Unable to resolve the default target for ffx command: target,show';
      await assert.rejects(() => ffx.showTarget(), new Error(errorMessage));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target show for the specified device', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'test-device', 'target', 'show'],
          'output': 'TARGET_SHOW_SENTINAL',
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const device = new FuchsiaDevice({ 'nodename': 'test-device' });
      const stdout = await ffx.showTarget(device);
      assert.strictEqual(stdout, 'TARGET_SHOW_SENTINAL');
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });

  describe('#ExportSnapshot', function() {
    it('calls ffx target snapshot for the default device successfully', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'snapshot', '-d', TEST_CWD],
          'output': 'TARGET_SNAPSHOT_SENTINAL',
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      const output = await ffx.exportSnapshotToCWD();
      assert.strictEqual(output, TEST_CWD);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target snapshot for the default device and fails', async function() {
      const errorMessage = 'Cannot snapshot device';
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'sample-device', 'target', 'snapshot', '-d', TEST_CWD],
          'output': new Error(errorMessage),
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      await assert.rejects(
        () => ffx.exportSnapshotToCWD(),
        new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
      );
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('does not call ffx target snapshot without a target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx();
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const errorMessage = 'Unable to resolve the default target for ffx command: target,snapshot,-d,/path/to/workspace';
      await assert.rejects(() => ffx.exportSnapshotToCWD(), new Error(errorMessage));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('calls ffx target snapshot for the specified device', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          'args': ['--target', 'test-device', 'target', 'snapshot', '-d', TEST_CWD],
          'output': 'TARGET_SNAPSHOT_SENTINAL',
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      ffx.targetDevice = SAMPLE_DEVICE;

      let device = new FuchsiaDevice({ 'nodename': 'test-device' });
      let output = await ffx.exportSnapshotToCWD(device);
      assert.strictEqual(output, TEST_CWD);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });

  describe('#events', function() {
    it('Verify set path events', async function() {
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockFfx(
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': new Error('should be caught'),
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'test-device', 'rcs_state': 'Y'},
          ],
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);
      let lastEvent: FfxEventType | undefined;
      ffx.onDidChangeConfiguration(event => {
        lastEvent = event;
      });
      await singleCommandDuration(); // constructor shouldn't have any command execution side-effects.
      assert.strictEqual(lastEvent, undefined);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 0));

      ffx.path = TEST_FFX;
      await singleCommandDuration(); // setter has command execution side-effect.
      assert.strictEqual(lastEvent, FfxEventType.ffxPathSet);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 1));

      // Ffx shouldn't call `target list` if path is `undefined`.
      ffx.path = undefined;
      await singleCommandDuration(); // no command execution side-effects expected.
      assert.strictEqual(lastEvent, FfxEventType.ffxPathReset);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 1));

      ffx.path = TEST_FFX;
      await singleCommandDuration();
      assert.strictEqual(lastEvent, FfxEventType.ffxPathSet);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
      assert.strictEqual(ffx.targetDevice?.nodeName, 'test-device');
    });
  });

  describe('#onSetTarget', function() {
    it('fired events are consistent with ffx targetDevice', async function() {
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockFfx(
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [{'nodename': 'device1'}],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [
            {'nodename': 'sample-device', 'rcs_state': 'N'},
          ],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [{'nodename': 'device2', 'rcs_state': 'Y'}],
        },
        {
          'args': ['--machine', 'json', 'target', 'list'],
          'output': [{'nodename': 'device2', 'rcs_state': 'Y'}],
        },
      );

      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const seenDevices: ([Error | string | undefined, Error | boolean | undefined])[] = [];
      ffx.onSetTarget(dev => {
        seenDevices.push([
          ffx.targetDevice?.nodeName === dev?.nodeName ? dev?.nodeName : (
            new Error(
              `onSetTarget device ${dev?.nodeName} !== ` +
              `ffx.targetDevice?.nodeName ${ffx.targetDevice?.nodeName}`
            )
          ),
          ffx.targetDevice?.connected === dev?.connected ? dev?.connected : (
            new Error(
              `onSetTarget connected ${dev?.connected} !== ` +
              `ffx.targetDevice?.connected ${ffx.targetDevice?.connected}`
            )
          ),
        ]);
      });

      // Previous Target: null; New Target: null.
      ffx.path = TEST_FFX;
      await singleCommandDuration(); // this setter has command execution side-effect.
      assert.deepStrictEqual(seenDevices, []);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 1));

      // Previous Target: null; New Target: device1.
      await ffx.refreshTargets();
      assert.deepStrictEqual(seenDevices, [['device1', false]]);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 2));

      // Previous Target: device1; New Target: device1.
      await ffx.refreshTargets();
      assert.deepStrictEqual(seenDevices, [['device1', false]]);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 3));

      // Previous Target: device1; New Target: sample-device.
      ffx.targetDevice = SAMPLE_DEVICE;
      await singleCommandDuration();
      assert.deepStrictEqual(seenDevices, [
        ['device1', false],
        ['sample-device', true],
      ]);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 3));

      // Previous Target: sample-device; New Target: sample-device.
      await ffx.refreshTargets();
      assert.deepStrictEqual(seenDevices, [
        ['device1', false],
        ['sample-device', true],
        ['sample-device', false],
      ]);
      assert.deepStrictEqual(actualInvocations, expectedInvocations.slice(0, 4));

      // Previous Target: sample-device; New Target: device2.
      // Previous Target: device2; New Target: device2.
      ffx.targetDevice = (await ffx.refreshTargets())['device2'];
      await singleCommandDuration();
      assert.deepStrictEqual(seenDevices, [
        ['device1', false],
        ['sample-device', true],
        ['sample-device', false],
        ['device2', true],
      ]);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });

  describe('#refreshTargets', function() {
    // targetListData: Targets = 2, DefaultTargetCount = 1, ConnectedTargetCount = 2
    const targetListData = [
      {
        'nodename': 'test-device',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'Y',
        'serial': 'serial-11111',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'target_type': 'test-product',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'target_state': 'Product',
        'addresses': ['fe80::41e7:ace8:59b7:3cb7%en11'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': false
      },
      {
        'nodename': 'another-device',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'Y',
        'serial': 'serial-222222',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'target_type': 'test-product',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'target_state': 'Product',
        'addresses': ['fe80::1010:1010:1010:1010%en11'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': true
      }
    ];

    // newTargetList: Targets = 3, DefaultTargetCount = 1, ConnectedTargetCount = 2
    const newTargetList = [
      {
        'nodename': 'dev1',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'Y',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'serial': 'na', 'target_type': 'na', 'target_state': 'na', 'addresses': ['127.0.0.1'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': true
      },
      {
        'nodename': 'dev2',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'Y',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'serial': 'na', 'target_type': 'na', 'target_state': 'na', 'addresses': ['127.0.0.1'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': false
      },
      {
        'nodename': 'dev3',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'N',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'serial': 'na', 'target_type': 'na', 'target_state': 'na', 'addresses': ['127.0.0.1'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': false
      }
    ];

    // newTargetListError: Targets = 2, DefaultTargetCount = 0, ConnectedTargetCount = 0
    const newTargetListError = [
      {
        'nodename': '<unknown1>',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'N',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'serial': 'na', 'target_type': 'na', 'target_state': 'na', 'addresses': ['127.0.0.1'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': false
      },
      {
        'nodename': '<unknown2>',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'rcs_state': 'N',
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'serial': 'na', 'target_type': 'na', 'target_state': 'na', 'addresses': ['127.0.0.1'],
        // eslint-disable-next-line @typescript-eslint/naming-convention
        'is_default': false
      }
    ];

    const TARGET_LIST_ARGS = ['--machine', 'json', 'target', 'list'];

    it('gets a map of device name to FuchsiaDevice and sets default to ffx default target', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          args: TARGET_LIST_ARGS,
          output: targetListData,
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      const deviceMap = await ffx.refreshTargets();

      assert.strictEqual(Object.entries(deviceMap).length, 2);
      assert.strictEqual(deviceMap['another-device']?.nodeName, 'another-device');
      assert.strictEqual(deviceMap['another-device']?.connected, true);
      assert.strictEqual(deviceMap['test-device']?.nodeName, 'test-device');
      assert.strictEqual(deviceMap['test-device']?.connected, true);
      assert.deepStrictEqual(ffx.targetDevice, deviceMap['another-device']);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('Verify device list and same default target after targetListData and then empty', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          args: TARGET_LIST_ARGS,
          output: targetListData,
        },
        {
          args: TARGET_LIST_ARGS,
          output: [],
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      // Already tested by 'gets a map of device name to FuchsiaDevice and sets default to ffx default target'.
      await ffx.refreshTargets();

      const deviceMap = await ffx.refreshTargets();

      assert.strictEqual(Object.entries(deviceMap).length, 1);
      assert.strictEqual(deviceMap['another-device']?.nodeName, 'another-device');
      assert.strictEqual(deviceMap['another-device']?.connected, false);
      assert.deepStrictEqual(ffx.targetDevice, deviceMap['another-device']);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('Verify device list and same default target after targetListData and then newTargetList', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          args: TARGET_LIST_ARGS,
          output: targetListData,
        },
        {
          args: TARGET_LIST_ARGS,
          output: newTargetList,
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      // Already tested by 'gets a map of device name to FuchsiaDevice and sets default to ffx default target'.
      await ffx.refreshTargets();

      const deviceMap = await ffx.refreshTargets();

      assert.strictEqual(Object.entries(deviceMap).length, 4);
      assert.strictEqual(deviceMap['another-device']?.nodeName, 'another-device');
      assert.strictEqual(deviceMap['another-device']?.connected, false);
      assert.strictEqual(deviceMap['dev1']?.nodeName, 'dev1');
      assert.strictEqual(deviceMap['dev1']?.connected, true);
      assert.strictEqual(deviceMap['dev2']?.nodeName, 'dev2');
      assert.strictEqual(deviceMap['dev2']?.connected, true);
      assert.strictEqual(deviceMap['dev3']?.nodeName, 'dev3');
      assert.strictEqual(deviceMap['dev3']?.connected, false);
      assert.deepStrictEqual(ffx.targetDevice, deviceMap['another-device']);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('Verify device list and same default target after targetListData and then newTargetListError', async function() {
      const {actualInvocations, expectedInvocations} = mockFfx(
        {
          args: TARGET_LIST_ARGS,
          output: targetListData,
        },
        {
          args: TARGET_LIST_ARGS,
          output: newTargetListError,
        },
      );
      const ffx = new Ffx(TEST_CWD, TEST_FFX);

      // Already tested by 'gets a map of device name to FuchsiaDevice and sets default to ffx default target'.
      await ffx.refreshTargets();

      const deviceMap = await ffx.refreshTargets();

      assert.strictEqual(Object.entries(deviceMap).length, 3);
      assert.strictEqual(deviceMap['another-device']?.nodeName, 'another-device');
      assert.strictEqual(deviceMap['another-device']?.connected, false);
      assert.strictEqual(deviceMap['<unknown1>']?.nodeName, '<unknown1>');
      assert.strictEqual(deviceMap['<unknown1>']?.connected, false);
      assert.strictEqual(deviceMap['<unknown2>']?.nodeName, '<unknown2>');
      assert.strictEqual(deviceMap['<unknown2>']?.connected, false);
      assert.deepStrictEqual(ffx.targetDevice, deviceMap['another-device']);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });

  it('Timeout while calling FFX Target List', async function() {
    const ffx = new Ffx(TEST_CWD, TEST_FFX);

    stubbedSpawn.spawnStubInfo.callsFake(function() {
      return stubbedSpawn.spawnEvent;
    });

    // Setting configuration can take a long time on remote connections, causing
    // timeout flakes.
    await noTimeout(this, vscode.workspace.getConfiguration('fuchsia').update('connectionTimeout', 10));
    try {
      await assert.rejects(
        () => ffx.refreshTargets(),
        new Error('ffx command timeout'),
      );
    } finally {
      await noTimeout(this, vscode.workspace.getConfiguration('fuchsia').update('connectionTimeout', undefined));
    }
  });

  it('calling FFX Target List with custom timeout', async function() {
    const ffx = new Ffx(TEST_CWD, TEST_FFX);

    stubbedSpawn.spawnStubInfo.callsFake(function() {
      setTimeout(() => {
        stubbedSpawn.spawnEvent.stdout?.emit('data', '[]');
        stubbedSpawn.spawnEvent.kill(0);
      }, 50);
      return stubbedSpawn.spawnEvent;
    });

    // Setting configuration can take a long time on remote connections, causing
    // timeout flakes.
    await noTimeout(this, vscode.workspace.getConfiguration('fuchsia').update('connectionTimeout', 1));
    try {
      assert.deepStrictEqual(await ffx.refreshTargets(100), {});
    } finally {
      await noTimeout(this, vscode.workspace.getConfiguration('fuchsia').update('connectionTimeout', undefined));
    }
  });
});
