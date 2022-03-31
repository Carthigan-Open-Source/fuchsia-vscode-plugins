// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below

import * as vscode from 'vscode';

export const DEBUG =
  vscode.workspace.getConfiguration().get('zxdb.debug') ?? false;
const zxdbOutput = vscode.window.createOutputChannel('zxdb');

function log(type: string, message: string) {
  let logMessage = `[${new Date().toISOString()}] ${type} (zxdb): ${message}`;
  console.log(logMessage);
  zxdbOutput.appendLine(logMessage);
}

export function debug(message: string) {
  if (DEBUG) {
    log('DEBUG', message);
  }
}

export function info(message: string, show: boolean = false) {
  log('INFO', message);
  if (show) {
    vscode.window.showInformationMessage(message);
  }
}

export function warn(message: string) {
  log('WARNING', message);
  vscode.window.showWarningMessage(message);
}

export function error(message: string) {
  log('DEBUG', message);
  vscode.window.showErrorMessage(message);
}
