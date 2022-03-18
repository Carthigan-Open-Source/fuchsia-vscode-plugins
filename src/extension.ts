// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { DeviceTreeItem, ListDevicesDataProvider } from './list_devices_view';
import { LoggingViewProvider } from './logging/view_provider';
import { ToolFinder } from './tool_finder';
import { TargetStatusBarItem } from './target_status_bar_item';

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

  // Use the console to output diagnostic information (console.log) and errors (console.error)
  // This line of code will only be executed once when your extension is activated
  console.log('Congratulations, your extension "Fuchsia" is now active!');

  let log = vscode.window.createOutputChannel('Fuchsia SDK');
  log.show();

  let toolFinder = new ToolFinder(log);
  let ffx = toolFinder.getFfx();
  // The command has been defined in the package.json file
  // Now provide the implementation of the command with registerCommand
  // The commandId parameter must match the command field in package.json
  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.hello_fuchsia', () => {
      // The code you place here will be executed every time your command is executed
      // Display a message box to the user
      vscode.window.showInformationMessage('Hello World from Fuchsia!');
    })
  );

  let deviceListProvider = new ListDevicesDataProvider(ffx);
  vscode.window.registerTreeDataProvider('fuchsia-device-outline', deviceListProvider);

  const loggingProvider = new LoggingViewProvider(context.extensionUri, ffx);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(LoggingViewProvider.viewType, loggingProvider));
  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.view_logs', (deviceKey?: DeviceTreeItem) => {
      loggingProvider.focusView(deviceKey?.device);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.send_feedback', () => {
      // The code you place here will be executed every time your command is executed
      vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),
    vscode.commands.registerCommand('vscode-fuchsia.list_devices', () => {
      deviceListProvider.refresh();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_reboot',
      async (deviceKey?: DeviceTreeItem) => {
        try {
          let output = await ffx.rebootTarget(deviceKey?.device);

          log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_show',
      async (deviceKey?: DeviceTreeItem) => {
        try {
          let output = await ffx.showTarget(deviceKey?.device);
          log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      }));

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_snapshot',
      (deviceKey?: DeviceTreeItem) => {
        vscode.window.showWarningMessage('snapshot not implemented...yet');
      })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_set_default',
      async (deviceKey?: DeviceTreeItem) => {
        if (!deviceKey) {
          vscode.window.showErrorMessage('A device must be selected to set as the default target.');
          return;
        }

        try {
          let output = await ffx.defaultTarget(deviceKey?.device);
          log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      })
  );

  new TargetStatusBarItem(context.subscriptions, ffx);
}

// this method is called when your extension is deactivated
export function deactivate() { }
