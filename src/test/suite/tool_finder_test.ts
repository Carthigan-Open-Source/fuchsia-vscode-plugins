// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as vscode from 'vscode';
import * as fs from 'fs';

import { ToolFinder } from '../../tool_finder';
import { describe, it } from 'mocha';
import { createSandbox, SinonSandbox } from 'sinon';

const CONFIG_ROOT_NAME = 'fuchsia';
const CONFIG_FFX_PATH = 'ffxPath';
const HOME_PATH: string = '/usr/user1';
const WORKSPACE_PATH: string = `${HOME_PATH}/workspace`;
const WORKSPACE_HOME_PATH: string = '~/workspace';
const WORKSPACE_ENV1_PATH: string = '${HOME}/workspace';
const WORKSPACE_ENV2_PATH: string = '$HOME/workspace';
const ARCH: string = 'x64';

const FFX_PATH_1: string = `${WORKSPACE_PATH}/tools/${ARCH}/ffx`;
const FFX_PATH_2: string = `${WORKSPACE_PATH}/tools2/${ARCH}/ffx`;
const FFX_PATH_ERR: string = `${WORKSPACE_PATH}/tools3/${ARCH}/ffx`;

const FFX_HOME_PATH_1: string = `${WORKSPACE_HOME_PATH}/tools/${ARCH}/ffx`;
const FFX_HOME_PATH_2: string = `${WORKSPACE_HOME_PATH}/tools2/${ARCH}/ffx`;

const FFX_ENV1_PATH_1: string = `${WORKSPACE_ENV1_PATH}/tools/${ARCH}/ffx`;
const FFX_ENV1_PATH_2: string = `${WORKSPACE_ENV1_PATH}/tools2/${ARCH}/ffx`;
const FFX_ENV2_PATH_1: string = `${WORKSPACE_ENV2_PATH}/tools/${ARCH}/ffx`;
const FFX_ENV2_PATH_2: string = `${WORKSPACE_ENV2_PATH}/tools2/${ARCH}/ffx`;

const FFX_REL1_PATH_1: string = `./tools/${ARCH}/ffx`;
const FFX_REL1_PATH_2: string = `./tools2/${ARCH}/ffx`;
const FFX_REL2_PATH_1: string = `tools/${ARCH}/ffx`;
const FFX_REL2_PATH_2: string = `tools2/${ARCH}/ffx`;

const FFX_MIX1_PATH_1: string = './tools/${ARCH}/ffx';
const FFX_MIX1_PATH_2: string = './tools2/${ARCH}/ffx';
const FFX_MIX2_PATH_1: string = '~/workspace/tools/$ARCH/ffx';
const FFX_MIX2_PATH_2: string = '~/workspace/tools2/$ARCH/ffx';

const FFX_ENV_ERR_1: string = './tools/$ARCH}/ffx';
const FFX_ENV_ERR_2: string = 'tools/${ARCH/ffx';
const FFX_ENV_ERR_3: string = `${WORKSPACE_HOME_PATH}/tools/\$ARCH}/ffx`;
const FFX_ENV_ERR_4: string = `${WORKSPACE_HOME_PATH}/tools/\${ARCH/ffx`;
const FFX_ENV_ERR_5: string = `${WORKSPACE_PATH}/tools/\$ARCH}/ffx`;
const FFX_ENV_ERR_6: string = `${WORKSPACE_PATH}/tools/\${ARCH/ffx`;
const FFX_ENV_NO_ERR: string = `${WORKSPACE_PATH}/tools/\${ARCH}/ffx`;
const FFX_ENV_ERR_7: string = '$HOME}/workspace/tools/${ARCH}/ffx';
const FFX_ENV_ERR_8: string = '${HOME/workspace/tools/${ARCH}/ffx';
const FFX_ENV_ERR_9: string = '${HOME/workspace/tools/ARCH}/ffx';

class WorkspaceSim {
  private log: vscode.OutputChannel;
  private toolFinder: ToolFinder | undefined;
  private eventChangeFfxPath: vscode.EventEmitter<vscode.ConfigurationChangeEvent>;
  private workspacePath = 'invalidPath';
  private ffxPath = 'invalidPath';

  constructor(sandbox: SinonSandbox) {
    //this.sandbox = sandbox;
    this.log = sandbox.spy(vscode.window.createOutputChannel)('test_ffx');

    // stub vscode.workspace.workspaceFolders[]
    sandbox.stub(vscode.workspace, 'workspaceFolders').get(() => [
      { uri: { path: this.workspacePath } },
      { uri: { path: 'invalidPath' } }
    ]);

    sandbox.stub(process, 'env').get(() => {
      return {
        'HOME': HOME_PATH, // eslint-disable-line @typescript-eslint/naming-convention
        'ARCH': ARCH, // eslint-disable-line @typescript-eslint/naming-convention
      };
    });

    // stub vscode.workspace.getConfiguration(CONFIG_ROOT_NAME).get('ffxPath');
    sandbox.stub(vscode.workspace, 'getConfiguration').withArgs(CONFIG_ROOT_NAME).returns({
      get: (path: string) => path === 'ffxPath' ? this.ffxPath : undefined,
      has: () => false,
      inspect: () => undefined,
      update: () => { throw new Error('Method not implemented.'); },
    });

    // stub fs.existsSync(path) for ffx path.
    sandbox.stub(fs, 'existsSync').callsFake(function (path: fs.PathLike) {
      return [FFX_PATH_1, FFX_PATH_2].includes(path.toString());
    });
    //
    this.eventChangeFfxPath = new vscode.EventEmitter<vscode.ConfigurationChangeEvent>();
    sandbox.stub(vscode.workspace, 'onDidChangeConfiguration').get(
      () => this.eventChangeFfxPath.event);

    //define toolFinder in setup()
    this.toolFinder = undefined;
  }

  public setup(workspacePath: string, ffxPath: string) {
    this.ffxPath = ffxPath;
    this.workspacePath = workspacePath;
    this.toolFinder = new ToolFinder(this.log);
  }

  public setFfxPath(ffxPath: string) {
    this.ffxPath = ffxPath;
    this.eventChangeFfxPath.fire({
      affectsConfiguration: (section: string, scope?: any): boolean => {
        return section === `${CONFIG_ROOT_NAME}.${CONFIG_FFX_PATH}`;
      }
    });
  }

  public getFfxPath() {
    return this.toolFinder?.getFfxPath();
  }
}

describe('ToolFinder', function () {
  const sandbox = createSandbox();
  var workspace: WorkspaceSim;

  this.beforeEach(function () {
    workspace = new WorkspaceSim(sandbox);
  });

  this.afterEach(function () {
    sandbox.restore();
  });

  describe('#FFX Paths', function () {
    it('Verify absolute path.', function () {
      workspace.setup('', FFX_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      workspace.setFfxPath(FFX_PATH_ERR);
      assert.strictEqual(workspace.getFfxPath(), undefined);
    });

    it('Verify home path.', function () {
      workspace.setup('', FFX_HOME_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      workspace.setFfxPath(FFX_HOME_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);
    });

    it('Verify env home path.', function () {
      workspace.setup('', FFX_ENV1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_ENV1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      workspace.setFfxPath(FFX_ENV2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_ENV2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify relative path.', function () {
      workspace.setup(`${WORKSPACE_PATH}`, FFX_REL1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_REL1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      workspace.setFfxPath(FFX_REL2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_REL2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify complex path using: relative path, env vars & home dir.', function () {
      workspace.setup(`${WORKSPACE_PATH}`, FFX_MIX1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_MIX1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      workspace.setFfxPath(FFX_MIX2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_MIX2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify env vars error in complex path.', function () {
      workspace.setup(`${WORKSPACE_PATH}`, FFX_ENV_ERR_1);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_2);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_3);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_4);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_5);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_6);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      // Positive example to verify test logic and that the value is not stucked.
      workspace.setFfxPath(FFX_ENV_NO_ERR);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      workspace.setFfxPath(FFX_ENV_ERR_7);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_8);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      workspace.setFfxPath(FFX_ENV_ERR_9);
      assert.strictEqual(workspace.getFfxPath(), undefined);
    });
  });
});
