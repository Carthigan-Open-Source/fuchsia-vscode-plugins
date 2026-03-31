// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, createStubInstance, type SinonStubbedInstance } from 'sinon';

import {
  TargetStatusBarItem, TargetPickAction, STATUS_PREFIX_CONNECTED,
  STATUS_PREFIX_NOT_CONNECTED, STATUS_PREFIX_EMPTY
}
  from '../../target_status_bar_item';
import { Ffx, FfxEventType, FuchsiaDevice } from '../../ffx';
import { ToolFinder } from '../../tool_finder';

import { macrotask } from './utils';

const DEVICE_NAME_0 = 'NodeA';
const DEVICE_NAME_1 = 'NodeB';
const DEVICE_NAME_2 = 'NodeC';
let device0: FuchsiaDevice;
let device1: FuchsiaDevice;
let device2: FuchsiaDevice;

describe('TargetStatusBarItemTest', function() {
  const sandbox = createSandbox();
  let onDidChangeConfiguration: vscode.EventEmitter<FfxEventType>;
  let onDefaultTargetChange: vscode.EventEmitter<FuchsiaDevice | null>;
  let toolFinder: SinonStubbedInstance<ToolFinder>;
  let ffxTools: SinonStubbedInstance<Ffx>;
  let defaultTarget: FuchsiaDevice | null = null;
  let subscriptions: { dispose(): any }[];
  let targetList: { [key: string]: FuchsiaDevice; };
  let commands: { [key: string]: (...args: any[]) => any; };

  this.beforeEach(function() {
    // Reset device settings for each test.
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device0 = new FuchsiaDevice({ nodename: DEVICE_NAME_0, rcs_state: 'Y' });
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device1 = new FuchsiaDevice({ nodename: DEVICE_NAME_1, rcs_state: 'Y' });
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device2 = new FuchsiaDevice({ nodename: DEVICE_NAME_2, rcs_state: 'N' });
    subscriptions = [];
    targetList = {
      [DEVICE_NAME_0]: device0,
      [DEVICE_NAME_1]: device1,
      [DEVICE_NAME_2]: device2
    };
    this.log = sandbox.spy(vscode.window.createOutputChannel)('test_ffx', { log: true });
    ffxTools = createStubInstance(Ffx);
    // eslint-disable-next-line @typescript-eslint/require-await
    ffxTools.refreshTargets.callsFake(async () => targetList);
    onDidChangeConfiguration = new vscode.EventEmitter<FfxEventType>();
    onDefaultTargetChange = new vscode.EventEmitter<FuchsiaDevice | null>();
    (ffxTools as Ffx).onDidChangeConfiguration = onDidChangeConfiguration.event;
    (ffxTools as Ffx).onSetTarget = onDefaultTargetChange.event;
    commands = {};

    sandbox.stub(vscode.commands, 'registerCommand').callsFake((command, callback) => {
      commands[command] = callback;
      return { dispose: () => { } };
    });

    sandbox.stub(ffxTools, 'targetDevice').get(() => defaultTarget);
    sandbox.stub(ffxTools, 'targetDevice').set((selectedDevice: FuchsiaDevice) => {
      defaultTarget = selectedDevice;
      onDefaultTargetChange.fire(selectedDevice);
    });

    toolFinder = createStubInstance(ToolFinder);
    sandbox.stub(toolFinder, 'ffx').get(() => ffxTools);
  });

  this.afterEach(function() {
    onDidChangeConfiguration.dispose();
    for (let subscription of subscriptions) {
      subscription.dispose();
    }
    subscriptions = [];
    commands = {};
    sandbox.restore();
  });

  describe('#constructor', function() {
    it('creates an instance of TargetStatusBarItem', function() {
      new TargetStatusBarItem(subscriptions, toolFinder);
    });
  });

  describe('#behavior', function() {
    it('Test Status bar', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_alignment, _priority) => {
        return statusBarItem;
      });

      // FFX path not set / invalid.
      new TargetStatusBarItem(subscriptions, toolFinder);
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX_EMPTY} Not connected`);

      // Default target = ${DEVICE_NAME_0}
      ffxTools.targetDevice = targetList[DEVICE_NAME_0];
      await macrotask();
      assert.strictEqual(statusBarItem.text,
        `${STATUS_PREFIX_CONNECTED} ${DEVICE_NAME_0}`);

      // Disconnect default target.
      ffxTools.targetDevice = targetList[DEVICE_NAME_2];
      await macrotask();
      assert.strictEqual(statusBarItem.text,
        `${STATUS_PREFIX_NOT_CONNECTED} ${DEVICE_NAME_2} (not connected)`);
    });

    it('Test showQuickPick UI components', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_alignment, _priority) => {
        return statusBarItem;
      });
      // eslint-disable-next-line @typescript-eslint/require-await
      let execStub = sandbox.stub(vscode.commands, 'executeCommand').callsFake(async (command: string, ...rest: any[]): Promise<void> => {
        assert.strictEqual(command, 'fuchsia.internal.target.switch');
        assert.strictEqual(rest.length, 1);
        ffxTools.targetDevice = rest[0];
      });
      new TargetStatusBarItem(subscriptions, toolFinder);

      // FFX event ffxPathSet, no default target
      ffxTools.hasValidFfxPath.callsFake(() => true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await macrotask();
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX_EMPTY} Not connected`);

      // Variables used for showQuickPick() stub. quickPickErrors tracks failed
      // assertions that occur inside the lambda.
      let selections = [
        `Use target device: ${DEVICE_NAME_0}`,
        `Use target device: ${DEVICE_NAME_1}`,
        `${DEVICE_NAME_2} not available`,
      ];
      let quickPickErrors: Error[] = [];
      let availableNonDefaultDevices = 0;

      // Mock showQuickPick & user behavior.
      sandbox.stub(vscode.window, 'showQuickPick').callsFake(
        async (items, _options, _token): Promise<vscode.QuickPickItem | undefined> => {
          if (!selections.length) {
            quickPickErrors.push(new Error('Too many showQuickPick invocations.'));
            return undefined;
          }

          const selection = selections.shift();

          items = 'then' in items ? await items : items as TargetPickAction[];

          availableNonDefaultDevices = items.filter(item => item.label.startsWith('Use target device: ')).length;

          // Get Quickpick item.
          const itemSelection = items.find(item => item.label === selection);

          // Check that the item selected exists.
          if (!itemSelection) {
            quickPickErrors.push(new Error(
              `Selection = "${selection}" is not in items = [${items.map(e => e.label)}]`
            ));
          }

          return itemSelection ?? undefined;
        });

      // Journey: [No Default] > Click status bar > Connect to target > NodeA
      assert.strictEqual('fuchsia.target.attach' in commands, true);
      commands['fuchsia.target.attach']();
      await macrotask();
      assert.deepStrictEqual(quickPickErrors, []);
      assert.deepStrictEqual(execStub.args[0], ['fuchsia.internal.target.switch', device0]);
      assert.deepStrictEqual(ffxTools.targetDevice, device0);
      assert.strictEqual(availableNonDefaultDevices, 2);

      // Journey: [Default=NodeA] > Click status bar > Connect to target > NodeB
      assert.strictEqual('fuchsia.target.attach' in commands, true);
      commands['fuchsia.target.attach']();
      await macrotask();
      assert.deepStrictEqual(quickPickErrors, []);
      assert.deepStrictEqual(execStub.args[1], ['fuchsia.internal.target.switch', device1]);
      assert.deepStrictEqual(ffxTools.targetDevice, device1);
      assert.strictEqual(availableNonDefaultDevices, 1);

      // Verify the number of times we called exec.
      assert.deepStrictEqual(execStub.args.length, 2);
    });

    it('Update ffx path if not set, when clicking on the status bar icon', () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_alignment, _priority) => {
        return statusBarItem;
      });

      new TargetStatusBarItem(subscriptions, toolFinder);
      ffxTools.hasValidFfxPath.callsFake(() => false);

      assert.strictEqual('fuchsia.target.attach' in commands, true);
      commands['fuchsia.target.attach']();
      assert(toolFinder.updateFfxPath.calledOnce);
    });
  });
});
