// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { LoggingViewProvider } from './logging/view_provider';
import { ToolFinder } from './tool_finder';
import { TargetStatusBarItem } from './target_status_bar_item';
import { FuchsiaDevice } from './ffx';

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

  let log = vscode.window.createOutputChannel('Fuchsia SDK');
  log.show();

  let toolFinder = new ToolFinder(log);
  let ffx = toolFinder.getFfx();

  const loggingProvider = new LoggingViewProvider(context.extensionUri, ffx);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(LoggingViewProvider.viewType, loggingProvider));
  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.view_logs', (device?: FuchsiaDevice) => {
      loggingProvider.focusView(device);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.send_feedback', () => {
      // The code you place here will be executed every time your command is executed
      vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_reboot',
      async (device?: FuchsiaDevice) => {
        try {
          let output = await ffx.rebootTarget(device);
          log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_show',
      async (device?: FuchsiaDevice) => {
        try {
          let output = await ffx.showTarget(device);
          log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      }));

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_snapshot',
      (device?: FuchsiaDevice) => {
        vscode.window.showWarningMessage('snapshot not implemented...yet');
      })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_set_default',
      async (device?: FuchsiaDevice) => {
        if (!device) {
          vscode.window.showErrorMessage('A device must be selected to set as the default target.');
          return;
        }

        try {
          let output = await ffx.defaultTarget(device);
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
