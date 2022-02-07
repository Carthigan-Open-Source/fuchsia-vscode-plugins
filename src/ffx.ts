// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { ChildProcessWithoutNullStreams, spawn, spawnSync } from "child_process";

export interface FfxDef {
  getTargetList() : any;
  output(args: string[]): string;
  spawn(args: string[]): ChildProcessWithoutNullStreams | undefined;
}

export class Ffx implements FfxDef{
  private log: vscode.OutputChannel;
  private ffxPath: string | undefined;

  constructor(log: vscode.OutputChannel, ffxPath?: string) {
    this.log = log;
    this.ffxPath = ffxPath;
  }

  public setFfxPath(ffxPath: string | undefined) {
    this.ffxPath = ffxPath;
  }

  public output(args: string[]): string {
    if (this.ffxPath === undefined) {
      return "";
    }
    const result = spawnSync(this.ffxPath, args);
    return result.stdout;
  }

  public spawn(args: string[]): ChildProcessWithoutNullStreams | undefined {
    if (this.ffxPath === undefined) {
      return undefined;
    }
    const process = spawn(this.ffxPath, args);
    // TODO(fxbug.dev/93271): log would be simplified by ensuring this returns a stream where each
    // item is a single line in the output. In particular, when calling `process.stdout.on('data')`,
    // currently we can get two lines requiring client processing to split them. There's likely no
    // guarantee either that those lines will be complete.
    return process;
  }

  public getTargetList() : any {
    if(this.ffxPath === undefined) {
      this.log.appendLine(`The ffx path was not found`);
      return undefined;
    }

    this.log.appendLine(`Runing: ffx target list -f json`);
    const cmd = spawnSync(this.ffxPath, ['target', 'list', '-f', 'json']);

    const cmdError = cmd.error;
    if(cmdError) {
      this.log.appendLine(`getTargerList() Error: ${cmdError.message}`);
      this.log.show();
    }
    return JSON.parse(cmd.stdout);
  }
}