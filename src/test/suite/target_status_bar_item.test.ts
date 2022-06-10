// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as assert from 'assert';
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, createStubInstance } from 'sinon';

import { TargetStatusBarItem, TargetPickAction, TARGET_SELECT_COMMAND_ID, STATUS_PREFIX }
  from '../../target_status_bar_item';
import { Ffx, FfxEventType, FuchsiaDevice } from '../../ffx';
import { ToolFinder } from '../../tool_finder';

const DEVICE_NAME_0 = 'NodeA';
const DEVICE_NAME_1 = 'NodeB';
const device0 = new FuchsiaDevice({ nodename: DEVICE_NAME_0 });
const device1 = new FuchsiaDevice({ nodename: DEVICE_NAME_1 });

describe('TargetStatusBarItemTest', function () {
  const sandbox = createSandbox();
  let onDidChangeConfiguration: vscode.EventEmitter<FfxEventType>;
  let onDefaultTargetChange: vscode.EventEmitter<FuchsiaDevice>;
  let ffxTools: sinon.SinonStubbedInstance<Ffx>;
  let subscriptions: { dispose(): any }[];
  let targetList: { [key: string]: FuchsiaDevice; };
  let commands: { [key: string]: (...args: any[]) => any; };
  var log: vscode.OutputChannel;

  this.beforeEach(function () {
    subscriptions = [];
    targetList = {
      [DEVICE_NAME_0]: device0,
      [DEVICE_NAME_1]: device1
    };
    this.log = sandbox.spy(vscode.window.createOutputChannel)('test_ffx');
    ffxTools = createStubInstance(Ffx);
    ffxTools.getTargetList.callsFake(() => {
      return new Promise((resolve, reject) => {
        const defaultTargetName = Object.values(targetList).filter(target => target.isDefault())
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
      targetList[selectedDevice.nodeName].setDefault(true);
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
      new TargetStatusBarItem(subscriptions, ffxTools, log);
    });
  });

  describe('#behavior', function () {

    it('Test Status bar', async () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });

      // FFX path not set / invalid.
      new TargetStatusBarItem(subscriptions, ffxTools, log);
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX} No Target Selected`);

      // Default target = ${DEVICE_NAME_0}
      targetList[DEVICE_NAME_0].setDefault(true);
      onDefaultTargetChange.fire(targetList[DEVICE_NAME_0]);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text,
        `${STATUS_PREFIX} ${DEVICE_NAME_0}`);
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
      let execStub = sandbox.stub(vscode.commands, 'executeCommand');
      new TargetStatusBarItem(subscriptions, ffxTools, log);

      // FFX event ffxPathSet, no default target
      ffxTools.hasValidFfxPath.callsFake(() => true);
      onDidChangeConfiguration.fire(FfxEventType.ffxPathSet);
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(statusBarItem.text, `${STATUS_PREFIX} No Target Selected`);

      enum Menu {
        targetSelectNoTarget,
        targetSelectReturnTarget
      };

      // Variables used for showQuickPick() stub. showQuickPickErrors saves error that occur inside
      // the lambda.
      let state = Menu.targetSelectNoTarget;
      let showQuickPickErrors = '';

      // Mock showQuickPick & user behavior.
      sandbox.stub(vscode.window, 'showQuickPick').callsFake(
        (items, _options, _token): Promise<vscode.QuickPickItem | undefined> => {
          let selection: TargetPickAction | undefined;
          let newState: Menu;

          // Find newState and simulate user selection.
          if (state === Menu.targetSelectNoTarget) {
            selection = new TargetPickAction(`Default target: ${DEVICE_NAME_0}`,
              device0, 'vscode-fuchsia.target_set_default');
            newState = Menu.targetSelectReturnTarget;
          } else if (state === Menu.targetSelectReturnTarget) {
            selection = new TargetPickAction(`Set ${DEVICE_NAME_1} as default`,
              device1, 'vscode-fuchsia.target_set_default');
            newState = Menu.targetSelectReturnTarget;
          } else {
            throw new Error(`invalid state = ${state}`);
          }

          if ('then' in items) {
            showQuickPickErrors += 'Error: The items are a promise';
            return quickPickOption(undefined);
          } else {
            // Check that the item selected exists. The type of items is string[]
            let itemNames =
              (items as TargetPickAction[]).map((item): string => item.label || '');
            if (itemNames.includes(selection.label) === false) {
              showQuickPickErrors +=
                `Selection = "${selection.label}" is not in items` +
                ` = \n\t[${itemNames.toString()}]\n`;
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
      assert.strictEqual(execStub.args[0][0], 'vscode-fuchsia.target_set_default');
      assert.deepStrictEqual(execStub.args[0][1], device0);

      // Journey: [Default=NodeA] > Click status bar > Connect to target > NodeB
      assert.strictEqual(TARGET_SELECT_COMMAND_ID in commands, true);
      commands[TARGET_SELECT_COMMAND_ID]();
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.strictEqual(showQuickPickErrors, '');
      assert.strictEqual(execStub.args[1][0], 'vscode-fuchsia.target_set_default');
      assert.deepStrictEqual(execStub.args[1][1], device1);

    });

    it('Update ffx path if not set, when clicking on the status bar icon', () => {
      let statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
      sandbox.stub(vscode.window, 'createStatusBarItem').callsFake((_id, _alignment, _priority) => {
        return statusBarItem;
      });

      new TargetStatusBarItem(subscriptions, ffxTools, log);
      ffxTools.hasValidFfxPath.callsFake(() => false);

      let toolFinder = createStubInstance(ToolFinder);
      ffxTools.toolFinder = toolFinder;

      assert.strictEqual(TARGET_SELECT_COMMAND_ID in commands, true);
      commands[TARGET_SELECT_COMMAND_ID]();
      assert(toolFinder.updateFfxPath.calledOnce);
    });
  });
});
