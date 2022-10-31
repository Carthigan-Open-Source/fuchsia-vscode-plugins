// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, createStubInstance } from 'sinon';

import { COMMAND_TARGET_SELECT_ID } from '../../common-config';

import {
  TargetStatusBarItem, TargetPickAction, STATUS_PREFIX_CONNECTED,
  STATUS_PREFIX_NOT_CONNECTED, STATUS_PREFIX_EMPTY
}
  from '../../target_status_bar_item';
import { Ffx, FfxEventType, FuchsiaDevice } from '../../ffx';
import { ToolFinder } from '../../tool_finder';

const DEVICE_NAME_0 = 'NodeA';
const DEVICE_NAME_1 = 'NodeB';
const DEVICE_NAME_2 = 'NodeC';
let device0: FuchsiaDevice;
let device1: FuchsiaDevice;
let device2: FuchsiaDevice;

describe('TargetStatusBarItemTest', function () {
  const sandbox = createSandbox();
  let onDidChangeConfiguration: vscode.EventEmitter<FfxEventType>;
  let onDefaultTargetChange: vscode.EventEmitter<FuchsiaDevice>;
  let ffxTools: sinon.SinonStubbedInstance<Ffx>;
  let subscriptions: { dispose(): any }[];
  let targetList: { [key: string]: FuchsiaDevice; };
  let commands: { [key: string]: (...args: any[]) => any; };

  this.beforeEach(function () {
    // Reset device settings for each test.
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device0 = new FuchsiaDevice({ nodename: DEVICE_NAME_0, rcs_state: 'Y' });
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device1 = new FuchsiaDevice({ nodename: DEVICE_NAME_1, rcs_state: 'Y' });
    // eslint-disable-next-line @typescript-eslint/naming-convention
    device2 = new FuchsiaDevice({ nodename: DEVICE_NAME_1, rcs_state: 'N' });
    subscriptions = [];
    targetList = {
      [DEVICE_NAME_0]: device0,
      [DEVICE_NAME_1]: device1,
      [DEVICE_NAME_2]: device2
    };
    this.log = sandbox.spy(vscode.window.createOutputChannel)('test_ffx');
    ffxTools = createStubInstance(Ffx);
    ffxTools.getTargetList.callsFake(() => {
      return new Promise((resolve, reject) => {
        const defaultTargetName = Object.values(targetList).filter(target => target.isDefault)
          .map((target): string | undefined => target.nodeName)
          .reduce((prev, cur) => cur, undefined);
        let defaultTarget = defaultTargetName ? targetList[defaultTargetName] : null;
        if (defaultTarget !== null) {
          onDefaultTargetChange.fire(defaultTarget);
        }
        resolve(targetList);
      });
    });
    onDidChangeConfiguration = new vscode.EventEmitter<FfxEventType>();
    onDefaultTargetChange = new vscode.EventEmitter<FuchsiaDevice>();
    (ffxTools as Ffx).onDidChangeConfiguration = onDidChangeConfiguration.event;
    (ffxTools as Ffx).onSetTarget = onDefaultTargetChange.event;
    commands = {};

    sandbox.stub(vscode.commands, 'registerCommand').callsFake((command, callback) => {
      commands[command] = callback;
      return { dispose: () => { } };
    });

    ffxTools.defaultTarget.callsFake((selectedDevice: FuchsiaDevice) => {
      targetList[selectedDevice.nodeName].isDefault = true;
      return new Promise((resolve, reject) => {
        onDefaultTargetChange.fire(selectedDevice);
        resolve('');
      });
    });
  });

  this.afterEach(function () {
    onDidChangeConfiguration.dispose();
    for (let subscription of subscriptions) {
      subscription.dispose();
    }
    subscriptions = [];
    commands = {};
    sandbox.restore();
  });

  describe('#constructor', function () {
    it('creates an instance of TargetStatusBarItem', function () {
      new TargetStatusBarItem(subscriptions, ffxTools);
    });
  });

  describe('#behavior', function () {

    it('Test Status bar', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });

      // FFX path not set / invalid.
      new TargetStatusBarItem(subscriptions, ffxTools);
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX_EMPTY} Not connected`);

      // Default target = ${DEVICE_NAME_0}
      targetList[DEVICE_NAME_0].isDefault = true;
      onDefaultTargetChange.fire(targetList[DEVICE_NAME_0]);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        `${STATUS_PREFIX_CONNECTED} ${DEVICE_NAME_0}`);

      // Disconnect default target.
      targetList[DEVICE_NAME_0].rcsState = 'N';
      onDefaultTargetChange.fire(targetList[DEVICE_NAME_0]);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        `${STATUS_PREFIX_NOT_CONNECTED} ${DEVICE_NAME_0} (not connected)`);
    });

    let quickPickOption = (val: TargetPickAction | undefined):
      Promise<TargetPickAction | undefined> => {
      return new Promise((resolve, reject) => {
        resolve(val);
      });
    };

    it('Test showQuickPick UI components', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });
      let execStub = sandbox.stub(vscode.commands, 'executeCommand').callsFake((command: string, ...rest: any[]): Thenable<void> => {
        return new Promise((resolve, reject) => {
          assert.strictEqual(command, 'fuchsia.internal.target.setDefault');
          assert.strictEqual(rest.length, 1);
          let defaultDevice = rest[0] as FuchsiaDevice;
          Object.values(targetList).forEach(d => d.isDefault = false);
          defaultDevice.isDefault = true;
          resolve();
        });
      });
      new TargetStatusBarItem(subscriptions, ffxTools);

      // FFX event ffxPathSet, no default target
      ffxTools.hasValidFfxPath.callsFake(() => true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX_EMPTY} Not connected`);

      enum State {
        noDeviceSelected,
        device0Selected,
        device1Selected,
        invalid
      };

      // Variables used for showQuickPick() stub. showQuickPickErrors saves error that occur inside
      // the lambda.
      let state = State.noDeviceSelected;
      let showQuickPickErrors = '';
      let availableDevices = 0;

      // Mock showQuickPick & user behavior.
      sandbox.stub(vscode.window, 'showQuickPick').callsFake(
        (items, _options, _token): Promise<vscode.QuickPickItem | undefined> => {
          let selection: string | undefined;

          // Simulate user selection, update state
          switch (state) {
            case State.noDeviceSelected: selection = `Set ${DEVICE_NAME_0} as default`; break;
            case State.device0Selected: selection = `Set ${DEVICE_NAME_1} as default`; break;
            case State.device1Selected: selection = `${DEVICE_NAME_2} not available`; break;
            default:
              throw new Error(`invalid state = ${state}`);
          }
          state++;

          if ('then' in items) {
            showQuickPickErrors += 'Error: The items are a promise';
            return quickPickOption(undefined);
          } else {
            availableDevices = (items as TargetPickAction[])
              .map<number>((item) => item.label.startsWith('Set') ? 1 : 0)
              .reduce((acc, cur) => acc + cur);

            // Get Quickpick item.
            let itemSelection = (items as TargetPickAction[])
              .map((item) => item.label === selection ? item : undefined)
              .reduce((acc, cur) => acc ?? cur);

            // Check that the item selected exists.
            if (itemSelection === undefined) {
              let itemNames = (items as TargetPickAction[]).map((item): string => item.label || '');
              showQuickPickErrors +=
                `Selection = "${selection}" is not in items` +
                ` = \n\t[${itemNames.toString()}]\n`;
            }

            return quickPickOption(itemSelection);
          }
        });

      // Journey: [No Default] > Click status bar > Connect to target > NodeA
      assert.strictEqual(COMMAND_TARGET_SELECT_ID in commands, true);
      commands[COMMAND_TARGET_SELECT_ID]();
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(showQuickPickErrors, '');
      assert.strictEqual(execStub.args[0][0], 'fuchsia.internal.target.setDefault');
      assert.deepStrictEqual(execStub.args[0][1], device0);
      assert.strictEqual(availableDevices, 2);

      // Journey: [Default=NodeA] > Click status bar > Connect to target > NodeB
      assert.strictEqual(COMMAND_TARGET_SELECT_ID in commands, true);
      commands[COMMAND_TARGET_SELECT_ID]();
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(showQuickPickErrors, '');
      assert.strictEqual(execStub.args[1][0], 'fuchsia.internal.target.setDefault');
      assert.deepStrictEqual(execStub.args[1][1], device1);
      assert.strictEqual(availableDevices, 1);

      // Verify the number of times we called exec.
      assert.deepStrictEqual(execStub.args.length, 2);
    });

    it('Update ffx path if not set, when clicking on the status bar icon', () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });

      new TargetStatusBarItem(subscriptions, ffxTools);
      ffxTools.hasValidFfxPath.callsFake(() => false);

      let toolFinder = createStubInstance(ToolFinder);
      ffxTools.toolFinder = toolFinder;

      assert.strictEqual(COMMAND_TARGET_SELECT_ID in commands, true);
      commands[COMMAND_TARGET_SELECT_ID]();
      assert(toolFinder.updateFfxPath.calledOnce);
    });
  });
});
