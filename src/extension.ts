// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { spawn } from 'child_process';
import { ComponentExplorerDataProvider, TaskExplorerDataProvider, showComponent } from './components';
import { ToolFinder } from './tool_finder';
import { Ffx } from './ffx';
import { Fx } from './fx';
import * as logger from './logger';
import { TargetStatusBarItem } from './target_status_bar_item';
import { FuchsiaDevice } from './ffx';
import { setUpZxdb } from './zxdb';
import { setUpTestController } from './test_controller';
import { setUpWorkflowInteraction } from './workflow';
import { setUpFuchsiaTaskProvider } from './task_provider';
import { LogView } from './log_view';

/**
 * contains common bits needed by the various setup functions below
 */
export class Setup {

  /**
   * a handle to interact with ffx
   */
  ffx: Ffx;

  /**
   * a handle to interact with fx
   */
  fx: Fx;

  constructor(ctx: vscode.ExtensionContext) {
    const toolFinder = new ToolFinder();
    this.ffx = toolFinder.ffx;
    this.fx = toolFinder.fx;
  }
}

/**
 * called automatically by vscode when activating the plugin
 * (see package.json for activation points)
 */
export function activate(ctx: vscode.ExtensionContext) {
  // Initialize the logging first so it can be used by all other code.
  const log = vscode.window.createOutputChannel('Fuchsia SDK');
  logger.initLogger(log);

  let setup = new Setup(ctx);

  // TODO(fxbug.dev/98651): we're currently doing this every program
  // start -- we should find a better activation point
  ctx.subscriptions.push(
    vscode.commands.registerCommand('fuchsia.sendFeedback', () => {
      // The code you place here will be executed every time your command is executed
      void /* in bg */ vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),
  );

  setUpLogView(ctx, setup);
  setUpEmulatorInteraction(ctx, setup);
  setUpTargetInteraction(ctx, setup);
  setUpZxdb(ctx, setup);
  setUpComponentInteraction(ctx, setup);
  setUpTestController(ctx, setup);
  setUpWorkflowInteraction(ctx, setup);
  setUpFuchsiaTaskProvider(ctx);
}

/**
 * called automatically by vscode when deactivating the plugin
 */
export function deactivate() {
}

/**
 * initialize the logging view & related commands
 */
function setUpLogView(ctx: vscode.ExtensionContext, setup: Setup) {
  const logView = new LogView(setup.ffx);

  ctx.subscriptions.push(
    vscode.commands.registerCommand('fuchsia.viewLogs', (device?: FuchsiaDevice) => {
      logView.output?.show();
    })
  );
}

/**
 * initialize the target interaction commands (reboot, set target, etc)
 * and status bar item.
 */
function setUpEmulatorInteraction(ctx: vscode.ExtensionContext, setup: Setup) {
  let registerSimpleEmulatorCommand = (commandName: string,
    command: () => Promise<string>) => {
    ctx.subscriptions.push(
      vscode.commands.registerCommand(commandName,
        () => {
          let status = commandName.includes('start') ? 'starting' : 'stopping';
          void vscode.window.withProgress({
            location: vscode.ProgressLocation.Window,
            title: `target ${status}...`,
          }, async () => {
            try {
              let output = await command();
              await setup.ffx.getTargetList();
              logger.info(output, 'fuchsia');
            } catch (err: any) {
              logger.error(err);
              void vscode.window.showErrorMessage(
                `error with ${commandName}, see output for details`);
            }
          });
        })
    );
  };

  registerSimpleEmulatorCommand('fuchsia.emu.start',
    setup.ffx.startEmulator.bind(setup.ffx));
  registerSimpleEmulatorCommand('fuchsia.emu.startHeadless',
    setup.ffx.startEmulatorHeadless.bind(setup.ffx));
  registerSimpleEmulatorCommand('fuchsia.emu.stop',
    setup.ffx.stopEmulator.bind(setup.ffx));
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
        (device?: FuchsiaDevice) => {
          let status = commandName.includes('reboot') ? 'rebooting' : 'stopping';
          void vscode.window.withProgress({
            location: vscode.ProgressLocation.Window,
            title: `target ${status}...`,

          }, async () => {
            try {
              let output = await command(device);
              logger.info(output, 'fuchsia');
              if (status === 'rebooting') {
                await setup.ffx.targetDidReboot(`${device?.nodeName}`);
              }
              if (status === 'stopping') {
                await setup.ffx.getTargetList();
              }
            } catch (err: any) {
              logger.error(err);
              void vscode.window.showErrorMessage(
                `error with ${commandName}, see output for details`);
            }
          });
        })
    );
  };

  // set up commands...
  registerSimpleTargetCommand('fuchsia.target.reboot',
    setup.ffx.rebootTarget.bind(setup.ffx));
  registerSimpleTargetCommand('fuchsia.target.show',
    setup.ffx.showTarget.bind(setup.ffx));
  registerSimpleTargetCommand('fuchsia.target.powerOff',
    setup.ffx.poweroffTarget.bind(setup.ffx));

  ctx.subscriptions.push(
    vscode.commands.registerCommand('fuchsia.target.snapshot',
      async (device?: FuchsiaDevice) => {
        let path = await setup.ffx.exportSnapshotToCWD(device);
        let msg = `snapshot exported to ${path}`;
        logger.info(msg, 'fuchsia');

        if (await vscode.window.showInformationMessage(msg, 'Open folder')) {
          spawn('xdg-open', [path]);
        }
      })
  );

  ctx.subscriptions.push(
    vscode.commands.registerCommand('fuchsia.internal.target.setDefault',
      async (device?: FuchsiaDevice) => {
        if (!device) {
          void vscode.window.showErrorMessage('A device must be selected to set as the default target.');
          return;
        }

        try {
          let output = await setup.ffx.defaultTarget(device);
          logger.debug(`Result from setting default target: ${output}`);
        } catch (err: any) {
          void vscode.window.showErrorMessage(err);
        }
      })
  );

  // ...and the status bar item
  new TargetStatusBarItem(ctx.subscriptions, setup.ffx);
}

/**
 * initialize the component interaction commands (explorer, etc)
 */
function setUpComponentInteraction(ctx: vscode.ExtensionContext, setup: Setup) {
  const componentExplorer = new ComponentExplorerDataProvider(setup.ffx);
  vscode.window.registerTreeDataProvider('vscode-fuchsia.componentExplorer', componentExplorer);
  vscode.commands.registerCommand('fuchsia.refreshComponentExplorer', () =>
    componentExplorer.refresh()
  );
  vscode.commands.registerCommand('fuchsia.component.show', async (moniker?: string) => {
    if (!moniker) {
      moniker = await vscode.window.showInputBox({
        placeHolder: '(e.g. core/ui/scenic)',
        value: '',
        prompt: 'Enter a component moniker'
      });
    }
    if (!moniker) {
      return;
    }
    await showComponent(setup.ffx, moniker);
  });

  const taskExplorer = new TaskExplorerDataProvider(setup.ffx);
  vscode.window.registerTreeDataProvider('vscode-fuchsia.taskExplorer', taskExplorer);
  vscode.commands.registerCommand('fuchsia.refreshTaskExplorer', () =>
    taskExplorer.refresh()
  );
}
