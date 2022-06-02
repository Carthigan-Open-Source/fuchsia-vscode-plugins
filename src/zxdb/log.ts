// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below

import * as vscode from 'vscode';

export const DEBUG =
  vscode.workspace.getConfiguration().get('zxdb.debug') ?? false;
const zxdbOutput = vscode.window.createOutputChannel('zxdb');

/**
 * Base function to send an error of any type. The types are defined in the log functions defined
 * below.
 * @param type of log message = {'DEBUG', 'INFO', etc.}
 * @param message data for the log message.
 */
function log(type: string, message: string) {
  let logMessage = `[${new Date().toISOString()}] ${type} (zxdb): ${message}`;
  console.log(logMessage);
  zxdbOutput.appendLine(logMessage);
}

/**
 * Display debug log if zxdb.debug is enabled.
 * @param message data.
 */
export function debug(message: string) {
  if (DEBUG) {
    log('DEBUG', message);
  }
}

/**
 * Display info log. If show is true, show alert message.
 * @param message data.
 * @param show alert if true, default = false.
 */
export function info(message: string, show: boolean = false) {
  log('INFO', message);
  if (show) {
    vscode.window.showInformationMessage(message);
  }
}

/**
 * Display warning log and show warning alert.
 * @param message data.
 */
export function warn(message: string) {
  log('WARNING', message);
  vscode.window.showWarningMessage(message);
}

/**
 * Display error log and show error alert.
 * @param message data.
 */
export function error(message: string) {
  log('ERROR', message);
  vscode.window.showErrorMessage(message);
}
