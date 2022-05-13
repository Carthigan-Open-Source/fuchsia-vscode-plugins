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
import { zxdbConsole, startZxdbConsole } from './zxdb/zxdb';
import * as zxdblog from './zxdb/log';

import {
  ZxdbConfigurationProvider,
  ZxdbDebugAdapterFactory,
  ZxdbDebugAdapterTrackerFactory
} from './zxdb/zxdb';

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
      loggingProvider.resetAndShowView(device);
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

  // zxdb commands
  startZxdbConsole(ffx);
  context.subscriptions.push(
    vscode.commands.registerCommand('extension.zxdb.TestCommand', () => {
      zxdblog.info('Starting zxdb.command test', true);
      zxdbConsole.createZxdbTerminal();
      zxdbConsole.waitForZxdbConsole(10 * 60 * 1000)
        .then(
          value => {
            zxdblog.info('zxdb.command test successful!', true);
            zxdbConsole.destroyZxdbTerminal();
          },
          reason => {
            zxdblog.error('zxdb.command test failed');
          });
    }));

  context.subscriptions.push(vscode.commands.registerCommand(
    'extension.zxdb.pickProcess', (config) => {
      let promptText: string = '';
      if (config.request === 'launch') {
        promptText =
          'Launch(zxdb): Enter name of the process that will be launched.' +
          ' Hint: For components, it\'s usually the component name.';
      } else {
        promptText = 'Attach(zxdb): Enter name of the process to debug.' +
          ' The process should already be running or should be started separately.';
      }
      // In future, add code to run ps and give a list of process to pick
      // from.
      return vscode.window.showInputBox({
        placeHolder: '(e.g. hello-world-test)',
        value: '',
        prompt: promptText
      });
    }));

  context.subscriptions.push(vscode.commands.registerCommand(
    'extension.zxdb.enterLaunchCommand', (config) => {
      return vscode.window.showInputBox({
        placeHolder: '(e.g. fx test hello-world-test)',
        value: '',
        prompt:
          'Launch(zxdb): Enter launch command. This will be run in the vscode terminal.'
      });
    }));


  vscode.window.onDidCloseTerminal((t) => {
    zxdbConsole.onDidCloseTerminal(t);
  });

  // register a configuration provider for 'zxdb' debug type
  const provider = new ZxdbConfigurationProvider();
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider('zxdb', provider));

  let factory = new ZxdbDebugAdapterFactory();
  context.subscriptions.push(vscode.Disposable.from(
    vscode.debug.registerDebugAdapterDescriptorFactory('zxdb', factory)));

  let logger = new ZxdbDebugAdapterTrackerFactory();
  context.subscriptions.push(vscode.Disposable.from(
    vscode.debug.registerDebugAdapterTrackerFactory('zxdb', logger)));
}

// this method is called when your extension is deactivated
export function deactivate() { }
