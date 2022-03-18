// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as assert from 'assert';
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, createStubInstance } from 'sinon';

import { TargetStatusBarItem, TARGET_SELECT_COMMAND_ID } from '../../target_status_bar_item';
import { ACTION_CONNECT_TO_TARGET } from '../../target_status_bar_item';
import { Ffx, FfxEventType, FuchsiaDevice } from '../../ffx';

const DEVICE_NAME_0 = 'NodeA';
const DEVICE_NAME_1 = 'NodeB';

function createTargetList(): { [key: string]: FuchsiaDevice; } {
  return {
    [DEVICE_NAME_0]: new FuchsiaDevice({
      'nodename': DEVICE_NAME_0
    }),
    [DEVICE_NAME_1]: new FuchsiaDevice({
      'nodename': DEVICE_NAME_1
    })
  };
}

describe('TargetStatusBarItemTest', function () {
  const sandbox = createSandbox();
  let onDidChangeConfiguration: vscode.EventEmitter<FfxEventType>;
  let ffxTools: sinon.SinonStubbedInstance<Ffx>;
  let subscriptions: { dispose(): any }[];
  let targetList: { [key: string]: FuchsiaDevice; };
  let commands: { [key: string]: (...args: any[]) => any; };

  this.beforeEach(function () {
    subscriptions = [];
    targetList = createTargetList();
    ffxTools = createStubInstance(Ffx);
    ffxTools.getTargetList.resolves(targetList);
    onDidChangeConfiguration = new vscode.EventEmitter<FfxEventType>();
    (ffxTools as Ffx).onDidChangeConfiguration = onDidChangeConfiguration.event;
    commands = {};

    sandbox.stub(vscode.commands, 'registerCommand').callsFake((command, callback) => {
      commands[command] = callback;
      return { dispose: () => { } };
    });

    ffxTools.defaultTarget.callsFake((selectedDevice: FuchsiaDevice) => {
      targetList[selectedDevice.nodeName].setDefault(true);
      return new Promise((resolve, reject) => {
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
    it('Fetch device information when FfxEventType.ffxPathSet', function () {
      new TargetStatusBarItem(subscriptions, ffxTools);
      assert.strictEqual(ffxTools.getTargetList.called, false);
      ffxTools.hasValidFfxPath.resolves(true);
      targetList[DEVICE_NAME_0].setDefault(true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      assert.strictEqual(ffxTools.getTargetList.called, true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathReset);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      assert.strictEqual(ffxTools.getTargetList.calledTwice, true);
    });

    it('Test Status bar', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });

      // FFX path not set / invalid.
      new TargetStatusBarItem(subscriptions, ffxTools);
      assert.strictEqual(statusBarItem.text,
        '$(search-view-icon) Fuchsia Editor: [No Target Selected]');

      // FFX event ffxPathSet, no default target
      ffxTools.hasValidFfxPath.resolves(true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        '$(search-view-icon) Fuchsia Editor: [No Target Selected]');

      // FFX event ffxPathSet, default target = ${DEVICE_NAME_0}
      targetList[DEVICE_NAME_0].setDefault(true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        `$(search-view-icon) Fuchsia Editor: [${DEVICE_NAME_0}]`);
    });

    let quickPickOption = (val: string | undefined): Promise<string | undefined> => {
      return new Promise((resolve, reject) => {
        resolve(val);
      });
    };

    it('Test showQuickPick UI components', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });
      new TargetStatusBarItem(subscriptions, ffxTools);

      // FFX event ffxPathSet, no default target
      ffxTools.hasValidFfxPath.resolves(true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        '$(search-view-icon) Fuchsia Editor: [No Target Selected]');

      enum Menu {
        targetCommandsSelectTarget = 1,
        targetSelectNoTarget,
        targetSelectReturnTarget
      };

      // Variables used for showQuickPick() stub. showQuickPickErrors saves error that occur inside
      // the lambda.
      let state = Menu.targetCommandsSelectTarget;
      let callHash = 0;
      let showQuickPickErrors = '';

      // Mock showQuickPick & user behavior. Return type 'any' because the return should be
      // Promise<string | undefined> instead of Promise<vscode.QuickPickItem>.
      sandbox.stub(vscode.window, 'showQuickPick').callsFake(
        async (items, _options, _token): Promise<any> => {
          let selection: string | undefined;
          let newState: Menu;

          // Find newState and simulate user selection.
          if (state === Menu.targetCommandsSelectTarget) {
            callHash += 1;
            selection = ACTION_CONNECT_TO_TARGET;
            newState = targetList[DEVICE_NAME_0].isDefault() ? Menu.targetSelectReturnTarget :
              Menu.targetSelectNoTarget;
          } else if (state === Menu.targetSelectNoTarget) {
            callHash += 10;
            selection = `Connect to [${DEVICE_NAME_0}]`;
            newState = Menu.targetCommandsSelectTarget;
          } else if (state === Menu.targetSelectReturnTarget) {
            callHash += 100;
            selection = `Connect to [${DEVICE_NAME_1}]`;
            newState = Menu.targetCommandsSelectTarget;
          } else {
            throw new Error(`invalid state = ${state}`);
          }

          if ('then' in items) {
            showQuickPickErrors += 'Error: The items are a promise';
            return quickPickOption(undefined);
          } else {
            // Check that the item selected exists. The type of items is string[]
            let itemNames = (items as any[]).map((item): string => item.label || item);
            if (itemNames.includes(selection) === false) {
              showQuickPickErrors +=
                `Selection = "${selection}" is not in items = \n\t[${itemNames.toString()}]\n`;
              return quickPickOption(undefined);
            }
          }

          // Output
          state = newState;
          return quickPickOption(selection);
        });

      // Journey: [No Default] > Click status bar > Connect to target > NodeA
      assert.strictEqual(TARGET_SELECT_COMMAND_ID in commands, true);
      commands[TARGET_SELECT_COMMAND_ID]();
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(showQuickPickErrors, '');
      assert.strictEqual(callHash, 11);
      assert.strictEqual(statusBarItem.text,
        '$(search-view-icon) Fuchsia Editor: [NodeA]');

      // Journey: [Default=NodeA] > Click status bar > Connect to target > NodeB
      assert.strictEqual(TARGET_SELECT_COMMAND_ID in commands, true);
      commands[TARGET_SELECT_COMMAND_ID]();
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(showQuickPickErrors, '');
      assert.strictEqual(callHash, 112);
      assert.strictEqual(statusBarItem.text,
        '$(search-view-icon) Fuchsia Editor: [NodeB]');
    });
  });
});
