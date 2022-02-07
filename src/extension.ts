// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { ListDevicesDataProvider } from './listDevicesView';
import { LoggingViewProvider } from './logging';
import { ToolFinder } from './toolFinder';

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

  // Use the console to output diagnostic information (console.log) and errors (console.error)
  // This line of code will only be executed once when your extension is activated
  console.log('Congratulations, your extension "Fuchsia" is now active!');

  let log = vscode.window.createOutputChannel("Fuchsia SDK");
  log.show();

  let toolFinder = new ToolFinder(log);
  let ffx = toolFinder.getFfx();
  // The command has been defined in the package.json file
  // Now provide the implementation of the command with registerCommand
  // The commandId parameter must match the command field in package.json
  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.helloFuchsia', () => {
      // The code you place here will be executed every time your command is executed
      // Display a message box to the user
      vscode.window.showInformationMessage('Hello World from Fuchsia!');
    })
  );

  let deviceListProvider = new ListDevicesDataProvider(ffx);
  vscode.window.registerTreeDataProvider('fuchsia-device-outline', deviceListProvider);

  const provider = new LoggingViewProvider(context.extensionUri, ffx);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(LoggingViewProvider.viewType, provider));

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.sendFeedback', () => {
      // The code you place here will be executed every time your command is executed
      vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),
    vscode.commands.registerCommand('vscode-fuchsia.listDevices', () => {
      deviceListProvider.refresh();
    })
  );
}

// this method is called when your extension is deactivated
export function deactivate() { }
