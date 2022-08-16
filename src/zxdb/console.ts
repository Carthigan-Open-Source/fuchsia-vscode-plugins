// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below

import * as Net from 'net';
import * as vscode from 'vscode';
import { CONFIG_CONNECT_TIMEOUT } from '../common-config';
import { Ffx } from '../ffx';
import * as logger from '../logger';
import { ChildProcessWithoutNullStreams } from 'child_process';


const ZXDB_COMMAND_OPT = ['debug', 'connect', '--', '--enable-debug-adapter'];
// 5 seconds. Usually "ffx debug connect" takes less than 1 second.
const DEFAULT_ZXDB_TIMEOUT = 5000;
export const DEFAULT_SERVER_PORT = 15678;
type TimerCallback = () => void;

/**
 * Manage the zxdb console terminal and the underlying zxdb process (`ffx debug`).
 * This creates a terminal window which allows the developer to interact with
 * zxdb directly on the command line with the same instance that is providing
 * the debugger adapter to the IDE.
 */
export class ZxdbConsole {
  process: ChildProcessWithoutNullStreams | undefined;
  session: vscode.DebugSession | undefined;
  terminal: vscode.Terminal | undefined;
  terminalPID: number | undefined;
  timer: NodeJS.Timeout | undefined;
  timerCallback: TimerCallback | undefined;
  ffx: Ffx;

  public constructor(ffx: Ffx) {
    this.ffx = ffx;
  }

  public createZxdbTerminal(session: vscode.DebugSession) {
    if (this.terminal) {
      logger.debug(`terminal already created pid: ${this.terminalPID}`);
      return;
    }
    this.session = session;
    try {

      logger.debug('Starting new debug connection', 'zxdb-console');
      this.process = this.ffx.runFfxStreaming(ZXDB_COMMAND_OPT);
      if (!this.process) {
        logger.warn('Cannot start zxdb, no path to ffx');
        return;
      }

      this.process.stdout.on('data', (data) => { this.processOutput('stdout', data); });
      this.process.stderr.on('data', (data) => { this.processOutput('stderr', data); });
      this.process.on('close', (code) => { this.handleOnClose(code); });

    } catch (e) {
      logger.error('Cannot start zxdb console: ', 'zxdb-console', e);
      void vscode.window.showErrorMessage(
        `Cannot start console: ${(e instanceof Error) ? e.message : e}`);
    }
  }

  private sleep(ms: number) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private processOutput(source: string, data: string) {
    if (this.session?.id === vscode.debug.activeDebugSession?.id) {
      vscode.debug.activeDebugConsole.appendLine(`${source}: ${data}`);
    } else {
      logger.warn(`${source}: ${data}`, 'zxdb');
    }
  }

  private handleOnClose(code: number | null) {
    logger.warn(`debugger connection closed: ${code}`, 'zxdb');
  }

  /**
   * Await for the spawned zxdb console to be ready. If we cannot connect to zxdb, the user will
   * receive an error message and the zxdb process and window will be closed.
   * @param timeoutOverride this overrides the default timeout.
   * @returns void promise.
   */
  public waitForZxdbConsole(timeoutOverride?: number) {
    return new Promise<void>((resolve, reject) => {
      // We check when the zxdb console is ready by connecting to the debug adapter server port.
      // Once the connection succeeds, it means that the server is ready. We then disconnect and
      // continue debugging.
      let timeout: number = timeoutOverride ??
        vscode.workspace.getConfiguration().get(CONFIG_CONNECT_TIMEOUT, DEFAULT_ZXDB_TIMEOUT);

      let socket: Net.Socket;
      let connected = false;
      let retry = true;
      let connect = () => {
        socket = new Net.Socket();
        socket.connect(DEFAULT_SERVER_PORT, 'localhost');

        logger.debug(`attempting to connect to localhost:${DEFAULT_SERVER_PORT}`);
        socket.on('connect', () => {
          connected = true;
          logger.info('zxdb console has started.');
          socket.destroy();
          resolve();
        });

        let retryConnect = async () => {
          if (retry) {
            socket.destroy();
            await this.sleep(1000);
            connect();
          }
        };

        socket.on('error', (err) => {
          logger.debug(`socket error - ${err}`);
          void /* in bg */ retryConnect();
        });
      };

      connect();
      this.timerCallback = () => {
        logger.debug('timeout expired', 'zxdb');
        retry = false;
        if (socket) {
          socket.destroy();
        }
        if (!connected) {
          this.destroyZxdbTerminal();
          logger.info('Timeout starting zxdb console.');
          reject(
            new Error('Timeout starting zxdb console. See https://fuchsia.googlesource.com/vscode-plugins/+/refs/heads/main/TROUBLESHOOTING_ZXDB.md'));
        }
      };

      this.timer = setTimeout(this.timerCallback, timeout);
    });
  }

  /**
   * Kill zxdb process and close the terminal window.
   */
  public destroyZxdbTerminal() {
    logger.info('zxdb console is destroyed.');
    if (this.terminalPID) {
      process.kill(-this.terminalPID);
      this.terminalPID = undefined;
    }
    if (this.terminal) {
      this.terminal.dispose();
      this.terminal = undefined;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  /**
   * Call this method when any vscode terminal window is closed.
   * @param terminal that has been closed.
   */
  public closeTerminal(terminal: vscode.Terminal) {
    if (terminal === this.terminal) {
      if (this.timer) {
        clearTimeout(this.timer);
      }
      if (this.timerCallback) {
        this.timerCallback();
      }
    }
  }
}
