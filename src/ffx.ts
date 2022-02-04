// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { ChildProcessWithoutNullStreams, spawn, spawnSync } from "child_process";
import { getToolPath } from "./toolFinder";

export class Ffx {
  private readonly _ffxPath: string | undefined;
  constructor() {
    this._ffxPath = getToolPath('ffx');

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
    const process = spawn(this._ffxPath, ['--machine', 'json', 'log']);
    // TODO: probably abstract this into its own stream.
    return process;
  }
}