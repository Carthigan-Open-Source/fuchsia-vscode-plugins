// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { disposeAnalytics, initAnalytics, setUpAnalyticsEvents } from './analytics/setup';
import { LoggingViewProvider } from './logging/view_provider';
import { ToolFinder } from './tool_finder';
import { Ffx } from './ffx';
import { TargetStatusBarItem } from './target_status_bar_item';
import { FuchsiaDevice } from './ffx';
import { zxdbConsole, startZxdbConsole } from './zxdb/zxdb';
import * as zxdblog from './zxdb/log';

import {
  ZxdbConfigurationProvider,
  ZxdbDebugAdapterFactory,
  ZxdbDebugAdapterTrackerFactory
} from './zxdb/zxdb';

/**
 * contains common bits needed by the various setup functions below
 */
class Setup {
  /**
   * the main plugin output channel
   */
  log: vscode.OutputChannel;

  /**
   * a handle to interact with ffx
   */
  ffx: Ffx;

  constructor(ctx: vscode.ExtensionContext) {
    this.log = vscode.window.createOutputChannel('Fuchsia SDK');
    this.log.show(true /* preserve existing focus */);

    const toolFinder = new ToolFinder(this.log);
    this.ffx = toolFinder.getFfx();
  }
}

/**
 * called automatically by vscode when activating the plugin
 * (see package.json for activation points)
 */
export async function activate(ctx: vscode.ExtensionContext) {
  // Init analytics before possible calls to other Fuchsia tools (e.g. ffx),
  // such that the extension could display the analytics notices properly.
  await initAnalytics(ctx);
  let setup = new Setup(ctx);

  // TODO(fxbug.dev/98651): we're currently doing this every program
  // start -- we should find a better activation point
  ctx.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.send_feedback', () => {
      // The code you place here will be executed every time your command is executed
      vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),
  );

  setUpLoggingView(ctx, setup);
  setUpTargetInteraction(ctx, setup);
  setUpZxdb(ctx, setup);

  // Set up analytics events as the last step, as ffx calls in the activation process should not be
  // considered as user initiated actions.
  setUpAnalyticsEvents(setup.ffx);
}

/**
 * called automatically by vscode when deactivating the plugin
 */
export function deactivate() {
  disposeAnalytics();
}

/**
 * initialize the logging view & related commands
 */
function setUpLoggingView(ctx: vscode.ExtensionContext, setup: Setup) {
  // initialize the view
  const loggingProvider = new LoggingViewProvider(ctx.extensionUri, setup.ffx);
  ctx.subscriptions.push(
    vscode.window.registerWebviewViewProvider(LoggingViewProvider.viewType, loggingProvider));

  // set up command-palette commands
  ctx.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.view_logs', (device?: FuchsiaDevice) => {
      loggingProvider.resetAndShowView(device);
    })
  );
}

/**
 * initialize the target interaction commands (reboot, set target, etc)
 * and status bar item.
 */
function setUpTargetInteraction(ctx: vscode.ExtensionContext, setup: Setup) {
  let registerSimpleTargetCommand = (commandName: string,
    command: (device?: FuchsiaDevice) => Promise<string>) => {
    ctx.subscriptions.push(
      vscode.commands.registerCommand(commandName,
        async (device?: FuchsiaDevice) => {
          try {
            let output = await command(device);
            setup.log.appendLine(output);
          } catch (err: any) {
            vscode.window.showErrorMessage(err);
          }
        })
    );
  };
  // set up commands...
  registerSimpleTargetCommand('vscode-fuchsia.target_reboot',
    setup.ffx.rebootTarget.bind(setup.ffx));
  registerSimpleTargetCommand('vscode-fuchsia.target_show',
    setup.ffx.showTarget.bind(setup.ffx));
  registerSimpleTargetCommand('vscode-fuchsia.target_power_off',
    setup.ffx.poweroffTarget.bind(setup.ffx));

  ctx.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_snapshot',
      (device?: FuchsiaDevice) => {
        vscode.window.showWarningMessage('snapshot not implemented...yet');
      })
  );

  ctx.subscriptions.push(
    vscode.commands.registerCommand('vscode-fuchsia.target_set_default',
      async (device?: FuchsiaDevice) => {
        if (!device) {
          vscode.window.showErrorMessage('A device must be selected to set as the default target.');
          return;
        }

        try {
          let output = await setup.ffx.defaultTarget(device);
          setup.log.appendLine(output);
        } catch (err: any) {
          vscode.window.showErrorMessage(err);
        }
      })
  );

  // ...and the status bar item
  new TargetStatusBarItem(ctx.subscriptions, setup.ffx, setup.log);
}

/**
 * register the zxdb DAP implementation and related commands
 */
function setUpZxdb(ctx: vscode.ExtensionContext, setup: Setup) {
  // TODO(fxbug.dev/100579): we should normalize this logging infrastructure so
  // we don't have multiple logging setups
  startZxdbConsole(setup.ffx);
  ctx.subscriptions.push(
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

  ctx.subscriptions.push(vscode.commands.registerCommand(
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
      // TODO(fxbug.dev/100581): add code to run ps and give a list of process
      // to pick from.
      return vscode.window.showInputBox({
        placeHolder: '(e.g. hello-world-test)',
        value: '',
        prompt: promptText
      });
    }));

  ctx.subscriptions.push(vscode.commands.registerCommand(
    'extension.zxdb.enterLaunchCommand', (config) => {
      return vscode.window.showInputBox({
        placeHolder: '(e.g. fx test hello-world-test)',
        value: '',
        prompt:
          'Launch(zxdb): Enter launch command. This will be run in the vscode terminal.'
      });
    }));


  vscode.window.onDidCloseTerminal((t) => {
    zxdbConsole.closeTerminal(t);
  });

  // register a configuration provider for 'zxdb' debug type
  const provider = new ZxdbConfigurationProvider();
  ctx.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider('zxdb', provider));

  let factory = new ZxdbDebugAdapterFactory();
  ctx.subscriptions.push(vscode.Disposable.from(
    vscode.debug.registerDebugAdapterDescriptorFactory('zxdb', factory)));

  let logger = new ZxdbDebugAdapterTrackerFactory();
  ctx.subscriptions.push(vscode.Disposable.from(
    vscode.debug.registerDebugAdapterTrackerFactory('zxdb', logger)));

}
