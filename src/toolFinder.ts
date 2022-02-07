// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Ffx, FfxDef } from './ffx';

const CONFIG_ROOT_NAME = "fuchsia";

export class ToolFinder {
  private workspaceFolders: vscode.WorkspaceFolder[] | undefined;
  private getConfiguration: (section?: string | undefined, scope?: any)
    => vscode.WorkspaceConfiguration;
  private onDidChangeConfiguration: vscode.Event<vscode.ConfigurationChangeEvent>;
  private env: NodeJS.ProcessEnv;
  private existsSync: (path: fs.PathLike) => boolean;

  findAbsolutePath(inputPath: string): string {    
    let toolPath = inputPath;
    if (inputPath.includes("$")) {
      toolPath = inputPath.replace(/\$([A-Z_]+[A-Z0-9_]*)|\${([A-Z_]+[A-Z0-9_]*)}/ig,
        (_, a, b) => {
          if (typeof a === 'string') {
            return this.env[a] || `\$${a}`;
          } else if (typeof b === 'string') {
            return this.env[b] || `\$\{${b}\}`;
          }
          return '';
        });
      if (toolPath.includes("$") || toolPath.includes("}")) {
        throw new Error(`The ffx path is not valid. path = "${toolPath}".`);
      }
    }
  
    if (toolPath.startsWith("~")) {
      if(!this.env.HOME){
        throw new Error(`Could not evaluate the home path for ffx. path = "${toolPath}".`);
      }
      return path.join(this.env.HOME, toolPath.substring(1)) as string;
    } else if(path.isAbsolute(toolPath)) {
      return toolPath;
    } else {
      const workspacePath = this.workspaceFolders?.map(folder => folder.uri.path)[0];
      if (workspacePath === undefined) {
        throw new Error(`Could not evaluate the workspace` +
          `relative path for ffx. path = "${toolPath}".`);
      }
      return path.join(workspacePath, toolPath) as string;
    }
  }
  
  findFfxPath(): string {
    const rawPath = this.getConfiguration(CONFIG_ROOT_NAME).get('ffxPath');
  
    if(typeof rawPath !== 'string') {
      throw new Error(`Could not get the ffxPath configuration.`);
    }
  
    if (rawPath.length === 0) {
      // TODO(fxbug.dev/93165): Try to guess the ffx path.
      throw new Error(`The path for the ffx executable could not be found.\n` +
      `Please set this path in 'Settings > Extensions > Fuchsia SDK'.`);
    }
  
    const ffxPath = this.findAbsolutePath(rawPath);
  
    if(!this.existsSync(ffxPath)) {
      throw new Error(`The path for the ffx executable was not found. path = "${ffxPath}".`);
    }
  
    return ffxPath;
  }

  updateFfxPath() {
    try {
      this.ffxPath = this.findFfxPath();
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

  private log: vscode.OutputChannel;
  private ffxPath: string | undefined;
  private ffx: Ffx;

  constructor(log: vscode.OutputChannel,
    workspaceFolders?:vscode.WorkspaceFolder[],
    getConfiguration?: typeof vscode.workspace.getConfiguration,
    onDidChangeConfiguration?: vscode.Event<vscode.ConfigurationChangeEvent>,
    env?: NodeJS.ProcessEnv,
    existsSync?: (path: fs.PathLike) => boolean) {
    // Definitions used for mocks.
    this.workspaceFolders = workspaceFolders || (vscode.workspace.workspaceFolders?
      [...vscode.workspace.workspaceFolders] : undefined);
    this.getConfiguration = getConfiguration || vscode.workspace.getConfiguration;
    this.onDidChangeConfiguration = onDidChangeConfiguration || 
      vscode.workspace.onDidChangeConfiguration;
    this.env = env || process.env;
    this.existsSync = existsSync || fs.existsSync;

    // Initialize class.
    this.log = log;
    this.ffx = new Ffx(log);
    this.updateFfxPath();
    this.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration(`${CONFIG_ROOT_NAME}.ffxPath`)) {
        this.updateFfxPath();
      }
    });
  }

  public getFfxPath(): string | undefined {
    return this.ffxPath;
  }

  public getFfx(): Ffx {
    return this.ffx;
  }
}