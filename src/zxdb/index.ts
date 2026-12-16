// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { execSync } from 'child_process';
import {
  type DebugAdapterTracker,
  type DebugAdapterTrackerFactory,
  type DebugConfiguration,
  type ProviderResult,
  type WorkspaceFolder,
} from 'vscode';

import { type DebugProtocol } from '@vscode/debugprotocol';

import { ZxdbConsole } from './console';
import * as logger from '../logger';
import { Ffx } from '../ffx';
import { Setup } from '../extension';
import { setUpAsyncBacktrace } from './async_backtrace';
import { spawn } from 'child_process';

const TROUBLESHOOTING_URL = 'https://fuchsia.googlesource.com/vscode-plugins/+/refs/heads/main/TROUBLESHOOTING_ZXDB.md';

export interface DebugTarget {
  attachDescriptor: string;
}

/**
 * register the zxdb DAP implementation and related commands
 */
export function setUpZxdb(ctx: vscode.ExtensionContext, setup: Setup) {
  setUpZxdbPrompts(ctx);
  setUpZxdbCommands(ctx, setup);
  setUpAsyncBacktrace(ctx, setup);

  const zxdbConsole = new ZxdbConsole(setup.fx);

  const provider = new ZxdbConfigurationProvider(setup.ffx);
  ctx.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider('zxdb', provider),
  );

  const adapterFactory = new ZxdbDebugAdapterFactory(zxdbConsole);
  ctx.subscriptions.push(
    vscode.debug.registerDebugAdapterDescriptorFactory('zxdb', adapterFactory),
  );

  const trackerFactory = new ZxdbDebugAdapterTrackerFactory(zxdbConsole);
  ctx.subscriptions.push(
    vscode.debug.registerDebugAdapterTrackerFactory('zxdb', trackerFactory),
  );
}

/**
 * register internal zxdb commands for prompting the user
 */
function setUpZxdbPrompts(ctx: vscode.ExtensionContext) {
  ctx.subscriptions.push(vscode.commands.registerCommand(
    'fuchsia.internal.zxdb.pickProcess',
    (config: unknown) => {
      const cfg = config as vscode.DebugConfiguration | undefined;
      let promptText: string;
      if (cfg?.request === 'launch') {
        promptText = 'Launch(zxdb): Enter name of the process that will be launched.' +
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
        prompt: promptText,
      });
    },
  ));

  ctx.subscriptions.push(vscode.commands.registerCommand(
    'fuchsia.internal.zxdb.enterLaunchCommand',
    () => {
      return vscode.window.showInputBox({
        placeHolder: '(e.g. fx test hello-world-test)',
        value: '',
        prompt:
          'Launch(zxdb): Enter launch command. This will be run in the vscode terminal.',
      });
    },
  ));

  ctx.subscriptions.push(vscode.commands.registerCommand(
    'fuchsia.internal.zxdb.enterAttachFilter',
    () => {
      return vscode.window.showInputBox({
        placeHolder: '(e.g. scenic)',
        value: '',
        prompt: 'Attach(zxdb): Enter a process or component identifier (name, koid, or URL).',
      });
    },
  ));
}

/**
 * register zxdb commands
 */
function setUpZxdbCommands(ctx: vscode.ExtensionContext, setup: Setup) {
  ctx.subscriptions.push(vscode.commands.registerCommand(
    'fuchsia.zxdb.attach',
    async (target?: string | DebugTarget) => {
      if (target === undefined || target === '') {
        target = await vscode.commands.executeCommand('fuchsia.internal.zxdb.enterAttachFilter');
      }
      if (!target) {
        return;
      }

      // This prevents attach errors, which can happen when rogue/orphaned zxdb/debug_agent
      // instances race to attach against the same process we're trying to attach to.
      // TODO(https://fxbug.dev/439932430, https://fxbug.dev/444045539): Consider removing this once
      // we properly cleanup interrupted VSCode zxdb debugging sessions and propagate actionable
      // attach errors.
      try {
        await stopAllExistingDebugSessions(setup.ffx);
      } catch {
        // Ignore errors from stopping the debugger.
      }

      const process = typeof target === 'string' ? target : target.attachDescriptor;
      return await vscode.debug.startDebugging(undefined, {
        name: 'Attach(zxdb)',
        type: 'zxdb',
        request: 'attach',
        process: process,
        recursive: true,
      });
    },
  ));

  ctx.subscriptions.push(vscode.commands.registerCommand(
    'fuchsia.zxdb.killAll',
    async () => {
      try {
        await stopAllExistingDebugSessions(setup.ffx);
      } catch {
        const choice = await vscode.window.showErrorMessage(
          'Could not stop existing debuggers.',
          'Show Logs',
          'Dismiss',
        );

        if (choice === 'Show Logs') {
          logger.show();
        }
      }
    },
  ));
}

export class ZxdbConfigurationProvider implements vscode.DebugConfigurationProvider {
  constructor(private readonly ffx: Ffx) { }

  // This method is called just before launching debug session.
  // Final updates to debug configuration can be done here.
  resolveDebugConfigurationWithSubstitutedVariables(
    _folder: WorkspaceFolder | undefined,
    config: DebugConfiguration,
  ): ProviderResult<DebugConfiguration> {
    // Return null if launch.json is empty or missing.
    if (!config.type && !config.request && !config.name) {
      logger.error('launch not configured correctly:', 'zxdb', config);
      void vscode.window.showErrorMessage(
        'launch.json does not have any zxdb configuration. Initial configurations will be ' +
        'added automatically, if not add it manually (Hint: Add Configuration -> zxdb...).\n' +
        'Next, pick a configuration in the launch configuration dropdown to start debugging.',
      );
      return null;
    }

    // Check for a target device before attempting to attach or launch.
    if (!this.ffx.targetDevice) {
      logger.error('No device selected, launching failed');
      void vscode.window.showErrorMessage(
        'No target device selected. Please select a target device',
      );
      return null;
    }

    // Verify that the request is either 'attach' or 'launch'.
    if (config.request === 'attach') {
      logger.info(`Attaching to ${config.process}`, 'zxdb');
    } else if (config.request === 'launch') {
      logger.info(`Launching process ${config.process}`, 'zxdb', config);
    } else {
      logger.error('Unknown launch config', 'zxdb', config);
      void vscode.window.showErrorMessage('Unknown launch configuration.');
      return null;
    }

    return config;
  }
}

export class ZxdbDebugAdapterFactory implements vscode.DebugAdapterDescriptorFactory {
  constructor(private readonly zxdbConsole: ZxdbConsole) { }

  async createDebugAdapterDescriptor(session: vscode.DebugSession):
  Promise<vscode.DebugAdapterDescriptor> {
    try {
      const portNumber = await this.zxdbConsole.lauchZxdb(session);
      logger.info('Creating the debug adapter client.');
      return new vscode.DebugAdapterServer(portNumber);
    } catch (err) {
      logger.error(`${String(err)}.\nSee ${TROUBLESHOOTING_URL}`);
      const dap = new ErrorFakeDap(`${String(err)}`);
      return new vscode.DebugAdapterInlineImplementation(dap);
    }
  }
}

// Sends a custom initialization error message through the DAP. The message is displayed in a
// pop-up dialog window and the debugging session ends.
// Note: using undefined produces the default error message "Couldn't find a debug adapter
// descriptor for debug type 'zxdb'...", and throwing an error instead has no effect.
class ErrorFakeDap implements vscode.DebugAdapter {
  private seq = 1;
  private send = new vscode.EventEmitter<vscode.DebugProtocolMessage>();
  onDidSendMessage: vscode.Event<vscode.DebugProtocolMessage> = this.send.event;

  constructor(private readonly errorMessage: string) { }

  handleMessage(message: DebugProtocol.ProtocolMessage): void {
    if (message.type === 'request') {
      if ((message as DebugProtocol.Request).command === 'initialize') {
        this.send.fire({
          body: { error: undefined },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          request_seq: message.seq,
          success: false,
          command: 'initialize',
          message: this.errorMessage,
          seq: this.seq++,
          type: 'response',
        });
      }
    }
  }

  dispose() { this.send.dispose(); }
}

/**
 * Track the communication between the editor and the debug adapter. This enables us to modify the
 * state of zxdb editor variables ( e.g. to close the zxdb terminal), and to log the communication
 * messages.
 */
class ZxdbDebugAdapterTracker implements DebugAdapterTracker {
  ignoreError = false;
  restart = false;
  launchPID: number | undefined = undefined;

  constructor(
    private readonly zxdbConsole: ZxdbConsole,
    private readonly session: vscode.DebugSession,
  ) { this.session = session; }

  public onWillStartSession() {
    vscode.debug.activeDebugConsole.appendLine('will start session');
    this.ignoreError = false;
    logger.debug('Starting debug session:', 'dap-tracker', this.session.configuration);
  }

  public onWillReceiveMessage(message: unknown) {
    const request = message as DebugProtocol.Request;
    if (request.command === 'disconnect') {
      // Ignore errors reported after this. The connection is closed by the
      // backend and hence debug adapter reports connection loss errors which
      // needs to be ignored. It might confuse users if these errors are shown.
      this.ignoreError = true;
      const disconnectRequest = request as { arguments?: { restart?: boolean } };
      this.restart = !!disconnectRequest?.arguments?.restart;
    } else if (request.command === 'terminate') {
      // Ignore errors reported after this. The connection is closed by the
      // backend and hence debug adapter reports connection loss errors.
      this.ignoreError = true;
    } else if (request.command === 'runInTerminal') {
      const response = message as DebugProtocol.RunInTerminalResponse;
      if (response.body.shellProcessId) {
        this.launchPID = getChildPID(response.body.shellProcessId);
      } else if (response.body.processId) {
        this.launchPID = response.body.processId;
      }
    }
    logger.debug('onWillReceiveMessage:', 'dap-tracker', message);
  }

  public onDidSendMessage(message: DebugProtocol.Message) {
    logger.debug('onDidSendMessage', 'dap-tracker', message);
  }

  public onWillStopSession() {
    logger.debug('onWillStopSession', 'dap-tracker');

    if (!this.restart) {
      this.zxdbConsole.destroyZxdbProcess();
    }
    destroyZxdbLaunch(this.launchPID);
    this.launchPID = undefined;
  }

  public onError(error: Error) {
    logger.error('onError', 'dap-tracker', error);

    if (!this.ignoreError) {
      void vscode.window.showErrorMessage(`Error: ${error.message}`);
    }
  }

  public onExit(code: number | undefined, signal: string | undefined) {
    logger.info('onExit', 'dap-tracker', code, signal);
  }
}

export class ZxdbDebugAdapterTrackerFactory implements DebugAdapterTrackerFactory {
  constructor(private readonly zxdbConsole: ZxdbConsole) { }

  public createDebugAdapterTracker(session: vscode.DebugSession):
  ProviderResult<DebugAdapterTracker> {
    return new ZxdbDebugAdapterTracker(this.zxdbConsole, session);
  }
}

// Methods to control launched process
/**
 * Get the child PID of a parent process.
 * @param pid of the parent process.
 * @returns the PID of the child.
 */
function getChildPID(pid: number): number | undefined {
  let childPID = undefined;
  if (process.platform !== 'win32') {
    try {
      childPID = Number(execSync(`pgrep -P ${pid}`, { encoding: 'utf-8' }));
      logger.debug(`Child process ID: ${childPID}`);
    } catch {
      logger.warn(`No child process found for PID: ${pid}`);
    }
  }
  return childPID;
}

/**
 * Kill the zxdb process with the given PID.
 * @param pid of zxdb instance.
 */
function destroyZxdbLaunch(pid: number | undefined) {
  if (pid) {
    logger.info(`zxdb launch (PID:${pid}) is destroyed.`);
    process.kill(-pid, 2); // SIGINT
  }
}

/**
 * Runs a command and returns a promise that resolves when the command completes successfully.
 */
function _runCommand(cmd: string, ...args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const process = spawn(cmd, args);
    process.on('close', (code) => {
      if (code) {
        reject(new Error(`Command "${JSON.stringify([cmd, ...args])}" exited with code ${code}.`));
      } else {
        resolve();
      }
    });

    process.on('error', (err) => {
      reject(new Error(`Failed to start command ${JSON.stringify([cmd, ...args])}: ${err}`));
    });
  });
}

/**
 * Stops the current debugging session and all running zxdb/debug_agent instances,
 * even ones that weren't launched by this extension.
 */
async function stopAllExistingDebugSessions(ffx: Ffx) {
  try {
    await Promise.allSettled([
      vscode.debug.stopDebugging(),
      _runCommand('killall', 'zxdb'),
    ]);
  } catch {
    // Ignore errors from stopping the debugger.
  }

  try {
    await ffx.runFfx(['component', 'stop', 'core/debugger']);
  } catch (err) {
    logger.error(`Unable to stop existing zxdb sessions: ${String(err)}`, 'zxdb');
    throw err;
  }
}
