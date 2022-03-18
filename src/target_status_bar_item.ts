// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { Ffx, FfxEventType, FuchsiaDevice } from './ffx';

// $(search-refresh) is a search icon for the status bar item.
const REFRESH_TARGET_LIST_ITEM = '$(search-refresh) Refresh List';
export const ACTION_CONNECT_TO_TARGET = 'Connect to Target';
const STATUS_BAR_PRIORITY = 1000;
// TODO(fxbug.dev/95634): Organize command ids across the extension.
export const TARGET_SELECT_COMMAND_ID = 'vscode-fuchsia.target_select';

export class TargetStatusBarItem {
  private ffxTools: Ffx;
  private targetList: { [key: string]: FuchsiaDevice; } = {};
  private fuchsiaStatusBarItem: vscode.StatusBarItem;

  private setBarItemText() {
    let defaultTarget = Object.values(this.targetList).filter(target => target.isDefault())
      .map(target => target.nodeName).reduce((prev, cur) => cur, 'No Target Selected');
    this.fuchsiaStatusBarItem.text = `$(search-view-icon) Fuchsia Editor: [${defaultTarget}]`;
  }

  private async refreshTargetList() {
    this.targetList = await this.ffxTools.getTargetList();
    this.setBarItemText();
  }

  private async showConnectToTarget() {
    let targetMap: { [key: string]: FuchsiaDevice; } = Object.assign({}, ...Object
      .values(this.targetList).map((target) => {
        const prefix = target.isDefault() ? 'Connected to' : 'Connect to';
        return ({ [`${prefix} [${target.nodeName}]`]: target });
      }));

    let items = Object.entries(targetMap).sort(([, a], [, b]) => {
      return a.isDefault() === b.isDefault() ? 0 : a.isDefault() ? -1 : 1;
    }).map(([k, v]) => k);

    items.push(REFRESH_TARGET_LIST_ITEM);
    let action = await vscode.window.showQuickPick(items, { placeHolder: 'Select Target' });
    if (action === undefined) {
      return;
    } else if (action === REFRESH_TARGET_LIST_ITEM) {
      await this.refreshTargetList();
      this.showConnectToTarget();
      return;
    }

    const selectedDevice = targetMap[action];
    if (!selectedDevice.isDefault()) {
      await this.ffxTools.defaultTarget(selectedDevice);
      // TODO(fxbug.dev/95599): Remove when there is an event for default target change.
      this.refreshTargetList();
    }
  }

  constructor(readonly contextSubscriptions: { dispose(): any }[], ffxTools: Ffx) {
    this.ffxTools = ffxTools;

    // Menu for selecting target action
    contextSubscriptions.push(
      vscode.commands.registerCommand(TARGET_SELECT_COMMAND_ID, async () => {
        let action = await vscode.window
          .showQuickPick([
            ACTION_CONNECT_TO_TARGET, 'Turn Off Target', 'Reboot Target'
          ]);
        if (action === ACTION_CONNECT_TO_TARGET) {
          this.showConnectToTarget();
        }
      })
    );

    // Target status-bar item
    this.fuchsiaStatusBarItem = vscode.window
      .createStatusBarItem(vscode.StatusBarAlignment.Right, STATUS_BAR_PRIORITY);
    this.fuchsiaStatusBarItem.command = TARGET_SELECT_COMMAND_ID;
    contextSubscriptions.push(this.fuchsiaStatusBarItem);
    this.setBarItemText();
    this.fuchsiaStatusBarItem.show();

    this.ffxTools.onDidChangeConfiguration(eventType => {
      switch (eventType) {
        case FfxEventType.ffxPathSet:
          this.refreshTargetList();
          break;
        case FfxEventType.ffxPathReset:
          this.targetList = {};
          this.setBarItemText();
          break;
      }
    });

    if (this.ffxTools.hasValidFfxPath()) {
      this.refreshTargetList();
    }
  }
}
