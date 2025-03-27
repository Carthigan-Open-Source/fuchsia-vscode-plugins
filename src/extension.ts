// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';

import { initAnalytics, setUpAnalyticsEvents } from './analytics/setup';
import { spawn } from 'child_process';
import { ToolFinder } from './tool_finder';
import { Ffx } from './ffx';
import { Fx } from './fx';
import * as logger from './logger';
import { TargetStatusBarItem } from './target_status_bar_item';
import { FuchsiaDevice } from './ffx';
import { setUpZxdb } from './zxdb';
import { setUpComponentInteraction } from './components';
import { setUpTestController } from './test_controller';
import { setUpFuchsiaTaskProvider } from './task_provider';
import { setUpWorkflowInteraction } from './workflow';
import { LogView } from './log_view';
import { registerCommandWithAnalyticsEvent } from './analytics/vscode_events';

/**
 * contains common bits needed by the various setup functions below
 */
export class Setup {

  /**
   * a ToolFinder instance
   */
  toolFinder: ToolFinder;

  /**
   * a handle to interact with ffx
   */
  ffx: Ffx;

  /**
   * a handle to interact with fx
   */
  fx: Fx;

  constructor(ctx: vscode.ExtensionContext) {
    // Initialize ffx with the default target as `$FUCHSIA_NODENAME`
    // corresponding to the default device from the last VSCode session.
    //
    // This allows the extension be in sync with terminal sessions and avoid
    // race conditions if both are activated upon initialization when VSCode is
    // opened.
    const previousSessionDefaultTarget = ctx?.environmentVariableCollection.get('FUCHSIA_NODENAME')?.value;

    this.toolFinder = new ToolFinder(previousSessionDefaultTarget);
    this.ffx = this.toolFinder.ffx;
    this.fx = this.toolFinder.fx;
  }
}

/**
 * called automatically by vscode when activating the plugin
 * (see package.json for activation points)
 */
export async function activate(ctx: vscode.ExtensionContext) {
  // Initialize the logging first so it can be used by all other code.
  const log = vscode.window.createOutputChannel('Fuchsia Extension', { log: true });
  logger.initLogger(log);

  // Init analytics before possible calls to other Fuchsia tools (e.g. ffx),
  // such that the extension could display the analytics notices properly.
  try {
    await initAnalytics(ctx);
  } catch (err) {
    // if analytics fails to initialize, it's not catastrophic,
    // so just continue on after logging
    logger.error('Unable to set up analytics, boldly continuing', undefined, err);
  };

  let setup = new Setup(ctx);

  // TODO(fxbug.dev/98651): we're currently doing this every program
  // start -- we should find a better activation point
  ctx.subscriptions.push(
    vscode.commands.registerCommand('fuchsia.sendFeedback', () => {
      // The code you place here will be executed every time your command is executed
      void /* in bg */ vscode.env.openExternal(vscode.Uri.parse(
        'https://bugs.fuchsia.dev/p/fuchsia/issues/entry?template=Fuchsia+Editor+Tooling'));
    }),

    registerCommandWithAnalyticsEvent('fuchsia.showOutput', () => {
      logger.show();
    })
  );

  setUpLogView(ctx, setup);
  setUpEmulatorInteraction(ctx, setup);
  setUpTargetInteraction(ctx, setup);
  setUpZxdb(ctx, setup);
  setUpComponentInteraction(ctx, setup);
  setUpTestController(ctx, setup);
  setUpWorkflowInteraction(ctx, setup);
  setUpFuchsiaTaskProvider(ctx);

  setUpAnalyticsEvents(ctx);

  await setUpDefaultTargetTerminalInteraction(ctx, setup);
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
    registerCommandWithAnalyticsEvent('fuchsia.viewLogs', (device?: FuchsiaDevice) => {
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
      registerCommandWithAnalyticsEvent(commandName,
        () => {
          let action = commandName.includes('start') ? 'starting' : 'stopping';
          void vscode.window.withProgress({
            location: vscode.ProgressLocation.Window,
            title: `${action} emulator...`,
          }, async () => {
            try {
              let output = await command();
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
    () => setup.ffx.startEmulator(false));
  registerSimpleEmulatorCommand('fuchsia.emu.startHeadless',
    () => setup.ffx.startEmulator(true));
  registerSimpleEmulatorCommand('fuchsia.emu.stop',
    () => setup.ffx.stopEmulator());
}

/**
 * initialize the target interaction commands (reboot, set target, etc)
 * and status bar item.
 */
function setUpTargetInteraction(ctx: vscode.ExtensionContext, setup: Setup) {
  let registerSimpleTargetCommand = (
    commandName: string,
    message: (device?: FuchsiaDevice) => string,
    command: (device?: FuchsiaDevice) => Promise<string>,
  ) => ctx.subscriptions.push(
    registerCommandWithAnalyticsEvent(commandName,
      (device?: FuchsiaDevice) => {
        void vscode.window.withProgress({
          location: vscode.ProgressLocation.Window,
          title: message(device),
        }, async () => {
          try {
            let output = await command(device);
            logger.info(output, commandName);
          } catch (err: any) {
            logger.error(`${err}`, commandName);
            void vscode.window.showErrorMessage(
              `error with ${commandName}, see output for details`);
          }
        });
      })
  );

  // set up commands...
  registerSimpleTargetCommand(
    'fuchsia.target.refresh',
    () => 'Refreshing targets...',
    async () => JSON.stringify(await setup.ffx.refreshTargets()),
  );
  registerSimpleTargetCommand(
    'fuchsia.target.show',
    device => `Dumping ${device?.nodeName || 'target'} info to Fuchsia Output...`,
    device => setup.ffx.showTarget(device),
  );
  registerSimpleTargetCommand(
    'fuchsia.target.reboot',
    device => `Rebooting ${device?.nodeName || 'target'}...`,
    device => setup.ffx.rebootTarget(device),
  );
  registerSimpleTargetCommand(
    'fuchsia.target.powerOff',
    device => `Powering off ${device?.nodeName || 'target'}...`,
    device => setup.ffx.poweroffTarget(device),
  );

  ctx.subscriptions.push(
    registerCommandWithAnalyticsEvent('fuchsia.target.snapshot',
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
    vscode.commands.registerCommand('fuchsia.internal.target.switch',
      (device?: FuchsiaDevice) => {
        if (!device) {
          void vscode.window.showErrorMessage('A device must be selected to set as the default target.');
          return;
        }

        setup.ffx.targetDevice = device;
      })
  );

  // ...and the status bar item
  new TargetStatusBarItem(ctx.subscriptions, setup.toolFinder);
}

/**
 * initializes the ffx IDE default target and allows the values to be propagated
 * as ffx default targets to IDE terminal instances.
 */
async function setUpDefaultTargetTerminalInteraction(ctx: vscode.ExtensionContext, setup: Setup) {
  try {
    // Ffx commands might take a bit longer during initialization.
    await setup.ffx.refreshTargets(5000);
  } catch (e) {
    logger.error('Unable to refresh devices', 'setUpDefaultTargetTerminalInteraction', e);
  }

  let lastDevice: string | undefined;
  const propagateFuchsiaNodename = (device: FuchsiaDevice | null) => {
    if (lastDevice === device?.nodeName) {
      return;
    }

    lastDevice = device?.nodeName;
    if (lastDevice) {
      ctx.environmentVariableCollection.replace('FUCHSIA_NODENAME', lastDevice, {
        applyAtProcessCreation: true,
        applyAtShellIntegration: true,
      });
    } else {
      ctx.environmentVariableCollection.delete('FUCHSIA_NODENAME');
    }
  };
  propagateFuchsiaNodename(setup.ffx.targetDevice);
  setup.ffx.onSetTarget(propagateFuchsiaNodename);
}
