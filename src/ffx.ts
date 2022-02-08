// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { ChildProcessWithoutNullStreams, spawn, spawnSync } from "child_process";
import { getToolPath } from "./toolFinder";

export interface FfxDef {
  getTargetList() : any;
  output(args: string[]): string;
  spawn(args: string[]): ChildProcessWithoutNullStreams | undefined;
}

export class Ffx implements FfxDef{
  private readonly _ffxPath: string | undefined;
  private _log: vscode.OutputChannel;
  constructor(log: vscode.OutputChannel) {
    this._ffxPath = getToolPath('ffx');
    this._log = log;

    if (this._ffxPath === undefined) {
      return;
    }
  }

  public output(args: string[]): string {
    if (this._ffxPath === undefined) {
      return "";
    }
    const result = spawnSync(this._ffxPath, args);
    return result.stdout;
  }

  public spawn(args: string[]): ChildProcessWithoutNullStreams | undefined {
    if (this._ffxPath === undefined) {
      return undefined;
    }
    const process = spawn(this._ffxPath, args);
    // TODO(fxbug.dev/93271): log would be simplified by ensuring this returns a stream where each
    // item is a single line in the output. In particular, when calling `process.stdout.on('data')`,
    // currently we can get two lines requiring client processing to split them. There's likely no
    // guarantee either that those lines will be complete.
    return process;
  }

  public getTargetList() : any {
    const ffxPath = getToolPath('ffx');
    if(ffxPath === undefined) {
      this._log.appendLine(`The ffx path was not found`);
      return undefined;
    }

    this._log.appendLine(`Runing: ffx target list -f json`);
    const cmd = spawnSync(ffxPath, ['target', 'list', '-f', 'json']);

    const cmdError = cmd.error;
    if(cmdError) {
      this._log.appendLine(`getTargerList() Error: ${cmdError.message}`);
      this._log.show();
    }
    return JSON.parse(cmd.stdout);
  }
}