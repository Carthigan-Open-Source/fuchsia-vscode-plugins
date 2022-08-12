// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below

import * as Net from 'net';
import * as vscode from 'vscode';
import { Ffx } from '../ffx';
import * as log from '../logger';

export const ZXDB_COMMAND_OPT = 'debug connect -- --enable-debug-adapter';
// 5 seconds. Usually "ffx debug connect" takes less than 1 second.
export const DEFAULT_ZXDB_TIMEOUT = 5000;
export const DEFAULT_SERVER_PORT = 15678;
type TimerCallback = () => void;

/**
 * Manage the zxdb console terminal and the underlying zxdb process (`ffx debug`).
 */
export class ZxdbConsole {
  terminal: vscode.Terminal | undefined;
  terminalPID: number | undefined;
  timer: NodeJS.Timeout | undefined;
  timerCallback: TimerCallback | undefined;
  ffx: Ffx;

  public constructor(ffx: Ffx) {
    this.ffx = ffx;
  }

  public createZxdbTerminal() {
    if (this.terminal) {
      return;
    }
    try {
      this.terminal = vscode.window.createTerminal('zxdb console');
      let ffxPath = this.ffx.path ?? 'ffx';
      let command = ffxPath + ' ' + ZXDB_COMMAND_OPT;
      this.terminal.sendText(command);
      this.terminal.show(true);
      this.terminal.processId.then((id) => {
        this.terminalPID = id;
        if (this.terminal) {
          log.info(
            `${this.terminal.name} launched with pid ${this.terminalPID}`);
        }
      });
    } catch (e) {
      let errMsg = '';
      if (typeof e === 'string') {
        errMsg = e;
      } else if (e instanceof Error) {
        errMsg = e.message;
      }
      vscode.window.showErrorMessage(errMsg);
    }
  }

  private sleep(ms: number) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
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
      let timeout: number =
        vscode.workspace.getConfiguration().get('zxdb.timeout') ??
        DEFAULT_ZXDB_TIMEOUT;
      if (timeoutOverride) {
        timeout = timeoutOverride;
      }
      let socket: Net.Socket;
      let connected = false;
      let retry = true;
      let connect = () => {
        socket = new Net.Socket();
        socket.connect(DEFAULT_SERVER_PORT, 'localhost');

        socket.on('connect', () => {
          connected = true;
          log.info('zxdb console has started.');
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
          log.debug('socket error - ' + err);
          retryConnect();
        });
      };

      connect();
      this.timerCallback = () => {
        retry = false;
        if (socket) {
          socket.destroy();
        }
        if (!connected) {
          this.destroyZxdbTerminal();
          log.info('Timeout starting zxdb console.');
          reject(
            'Timeout starting zxdb console. See https://fuchsia.googlesource.com/vscode-plugins/+/refs/heads/main/TROUBLESHOOTING_ZXDB.md');
        }
      };

      this.timer = setTimeout(this.timerCallback, timeout);
    });
  }

  /**
   * Kill zxdb process and close the terminal window.
   */
  public destroyZxdbTerminal() {
    log.info('zxdb console is destroyed.');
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
