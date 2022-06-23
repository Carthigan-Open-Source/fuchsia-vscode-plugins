// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as vscode from 'vscode';
import * as path from 'path';

import { ToolFinder } from '../../tool_finder';
import { describe, it, before, beforeEach, after } from 'mocha';

class WorkspaceDirs {
  private baseDir: string;
  path: string;
  other: string;
  home: string;


  constructor() {
    this.baseDir = path.join(vscode.workspace.workspaceFolders![0].uri.path, '..');
    this.path = path.join(this.baseDir, 'workspace');
    this.other = path.join(this.baseDir, 'other');

    this.home = path.join(this.baseDir, 'home');
    process.env.HOME = this.home;
  }

  async teardown() {
  }

  async setFfxPath(newPath: string, tools: ToolFinder) {
    // first, register to be notified when the config changes
    // (needa do this before changing it so we don't race)...
    let didChange: Promise<void> = new Promise((resolve, reject) => {
      let handler = tools.onDidUpdateFfx((evt) => {
        if (!evt.isInitial) {
          handler.dispose();
          resolve();
        }
      });
    });

    // ...then, change the config...
    await vscode.
      workspace.
      getConfiguration('fuchsia').
      update('ffxPath', newPath);

    // ... and finally wait till we register that it changes
    await didChange;
  }

  get extFfxPath() {
    return path.join(this.other, 'tools', 'x64', 'ffx');
  }

  get defaultFfx() {
    return path.join(this.path, 'tools', 'ffx');
  }
}

describe('ToolFinder', function () {
  let workspace: WorkspaceDirs;
  let tools: ToolFinder;
  let log: vscode.OutputChannel;

  before(function () {
    workspace = new WorkspaceDirs();
    log = vscode.window.createOutputChannel('Tool Finder Tests');
  });

  after(async function () {
    await workspace.teardown();
  });

  beforeEach(async function () {
    // reset before creating to simulate a blank slate
    // (change config, and wait to be notified that it changed)
    if (vscode.workspace.getConfiguration('fuchsia').get('ffxPath')) {
      // (only reset if it's set to speed things up)
      let didChange: Promise<void> = new Promise((resolve) => {
        let handler = vscode.workspace.onDidChangeConfiguration((evt) => {
          if (vscode.workspace.getConfiguration('fuchsia').get('ffxPath') === '') {
            handler.dispose(); // don't fire again
            resolve();
          }
        });
      });
      await vscode.
        workspace.
        getConfiguration('fuchsia').
        update('ffxPath', '');

      await didChange;
    }

    tools = new ToolFinder(log);
  });

  describe('for FFX', function () {
    it('should accept present absolute paths', async function () {
      await workspace.setFfxPath(workspace.extFfxPath, tools);
      assert.strictEqual(tools.getFfxPath(), workspace.extFfxPath);
    });

    it('should reject non-existing absolute paths', async function () {
      await workspace.setFfxPath('/this/path/is/unknown/ffx', tools);
      assert.strictEqual(tools.getFfxPath(), undefined);
    });

    it('should set the initial path automatically', async function () {
      // Test that ffxpath is auto-set to FFX_PATH_AUTO and the relative path saved in the
      // configuration.

      // gotta wait till we see that we went through the trouble of updating it first
      await new Promise<void>((resolve) => {
        let handler = tools.onDidUpdateFfx((evt) => {
          if (evt.isInitial) {
            handler.dispose();
            resolve();
          }
        });
      });
      assert.strictEqual(tools.getFfxPath(), workspace.defaultFfx);
    });

    it('should reject non-file paths', async function () {
      // this sets it to a folder, which is not a file, and therefore doesn't work
      await workspace.setFfxPath(path.dirname(workspace.extFfxPath), tools);
      assert.strictEqual(tools.getFfxPath(), undefined);
    });

    it('should reject non-executable paths', async function () {
      // this sets it to a folder, which is not a file, and therefore doesn't work
      await workspace.setFfxPath(path.join(path.dirname(workspace.extFfxPath), 'not-ffx'), tools);
      assert.strictEqual(tools.getFfxPath(), undefined);
    });

    it('should expand ~/ to $HOME', async function () {
      await workspace.setFfxPath('~/fuchsia-sdk/tools/x64/ffx', tools);
      assert.strictEqual(tools.getFfxPath(), `${workspace.home}/fuchsia-sdk/tools/x64/ffx`);
    });
    it('should not expand ~foo/ to anything', async function () {
      await workspace.setFfxPath('~foo/tools/x64/ffx', tools);
      assert.strictEqual(tools.getFfxPath(), `${workspace.path}/~foo/tools/x64/ffx`);
    });

    it('should accept present relative paths starting with ./', async function () {
      // leading ./
      await workspace.setFfxPath('./tools/x64/ffx', tools);
      assert.strictEqual(tools.getFfxPath(), `${workspace.path}/tools/x64/ffx`);
    });

    it('should accept present relative paths starting with a directory name', async function () {
      await workspace.setFfxPath('tools/x64/ffx', tools);
      assert.strictEqual(tools.getFfxPath(), `${workspace.path}/tools/x64/ffx`);
    });
  });
});
