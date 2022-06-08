// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.


import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Ffx } from './ffx';

const CONFIG_ROOT_NAME = 'fuchsia';

/**
 * ToolFinder creates and keeps a single Ffx class instance with an up-to-date path to the ffx
 * binary.
 */
export class ToolFinder {
  private log: vscode.OutputChannel;
  private ffxPath: string | undefined;
  private ffx: Ffx;

  constructor(log: vscode.OutputChannel) {
    this.log = log;
    const cwd = vscode.workspace.workspaceFolders?.map(folder => folder.uri.path)[0];
    this.ffx = new Ffx(log, cwd, undefined, this);
    this.updateFfxPath();
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration(`${CONFIG_ROOT_NAME}.ffxPath`)) {
        this.updateFfxPath();
      }
    });
  }

  /**
   * Get the single Ffx class instance with an up-to-date path to the ffx binary.
   * @returns Ffx class instance.
   */
  public getFfx(): Ffx {
    return this.ffx;
  }

  /**
   * For testing: get the path of the ffx binary.
   * @returns the path to the ffx binary.
   */
  public getFfxPath(): string | undefined {
    return this.ffxPath;
  }

  /**
   * Returns the full path to the ffx binary from a custom path. The custom path can be relative,
   * contain environment variables, and/or use the shell expansion symbol ‘~’ (for $HOME).
   * @param inputPath custom path to the ffx binary.
   * @param workspacePath the full path to the workspace.
   * @returns the full path to the ffx binary.
   */
  resolveAbsolutePath(inputPath: string, workspacePath: string | undefined): string {
    let toolPath = inputPath;
    if (inputPath.includes('$')) {
      toolPath = inputPath.replace(/\$([A-Z_]+[A-Z0-9_]*)|\${([A-Z_]+[A-Z0-9_]*)}/ig,
        (_, a, b) => {
          if (typeof a === 'string') {
            return process.env[a] || `\$${a}`;
          } else if (typeof b === 'string') {
            return process.env[b] || `\$\{${b}\}`;
          }
          return '';
        });
      if (toolPath.includes('$') || toolPath.includes('}')) {
        throw new Error(`The ffx path is not valid. path = "${toolPath}".`);
      }
    }

    if (toolPath.startsWith('~')) {
      if (!process.env.HOME) {
        throw new Error(`Could not evaluate the home path for ffx. path = "${toolPath}".`);
      }
      return path.join(process.env.HOME, toolPath.substring(1)) as string;
    } else if (path.isAbsolute(toolPath)) {
      return toolPath;
    } else {
      if (workspacePath === undefined) {
        throw new Error('Could not evaluate the workspace' +
          `relative path for ffx. path = "${toolPath}".`);
      }
      return path.join(workspacePath, toolPath) as string;
    }
  }

  /**
   * Tests if the ffx path exists and if it's an executable.
   *
   * @param ffxPath absolute path to the ffx binary.
   *
   * @throws error if this test fails.
   */
  async validateFfxPath(ffxPath: string) {
    if (!(await fs.promises.stat(ffxPath)).isFile()) {
      throw new Error(`The path for ffx is not a file. path = "${ffxPath}".`);
    }
    // Check if ffx is executable. This has no effect on Windows.
    await fs.promises.access(ffxPath, fs.constants.X_OK);
  }

  // TODO(fxbug.dev/98459): Handle searching multiple workspace folders.
  /**
   * If the user has not set the ffx binary path, this method searches for it in known locations
   * (e.g. tools/ffx), see README.md.
   * @param workspacePath the full path to the workspace folder
   * @returns the full path to the ffx binary.
   * @throws error if the ffx binary path was not found.
   */
  async findFfxPath(workspacePath: string | undefined): Promise<string> {
    if (workspacePath === undefined) {
      throw new Error('ffx path error: Cannot read the workspace folder.');
    }
    const ffxPaths = [path.join('.jiri_root', 'bin', 'ffx'), path.join('tools', 'ffx')];
    for (const ffxPath of ffxPaths) {
      const fullFfxPath = path.join(workspacePath, ffxPath);
      try {
        await this.validateFfxPath(fullFfxPath);
        return ffxPath;
      } catch (err) {
        if (err instanceof Error) {
          this.log.appendLine(`Warning: ${err.message}`);
        }
      }
    }
    throw new Error('Ffx could not be found.');
  }

  /**
   * Update the ffx binary path. This method is generally called when initializing, or when the
   * configuration path settings have changed.
   */
  async updateFfxPath() {
    try {
      const workspacePath = vscode.workspace.workspaceFolders?.map(folder => folder.uri.path)[0];
      const configFfxPath = vscode.workspace.getConfiguration(CONFIG_ROOT_NAME).get('ffxPath');

      if (typeof configFfxPath !== 'string') {
        throw new Error('Could not get the ffxPath configuration.');
      }

      let ffxPath = '';

      if (configFfxPath.length === 0) {
        ffxPath = await this.findFfxPath(workspacePath);
        vscode.workspace.getConfiguration(CONFIG_ROOT_NAME).update('ffxPath', ffxPath);
      } else {
        ffxPath = configFfxPath;
      }

      ffxPath = this.resolveAbsolutePath(ffxPath, workspacePath);
      await this.validateFfxPath(ffxPath);

      this.ffxPath = ffxPath;
    } catch (err) {
      if (err instanceof Error) {
        this.log.appendLine(`Error: ${err.message}`);
        this.ffxPath = undefined;
      }
    }

    this.ffx.setFfxPath(this.ffxPath);
    if (this.ffxPath) {
      this.log.appendLine(`FFX path set to '${this.ffxPath}'`);
    }
  }
}
