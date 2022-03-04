// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as vscode from 'vscode';
import * as fs from 'fs';

import { ToolFinder } from '../../tool_finder';
import * as ffx from '../../ffx';
import { describe, it } from 'mocha';
import { createSandbox, SinonSandbox, createStubInstance } from 'sinon';

const CONFIG_ROOT_NAME = 'fuchsia';
const CONFIG_FFX_PATH = 'ffxPath';
const HOME_PATH: string = '/usr/user1';
const WORKSPACE_PATH: string = `${HOME_PATH}/workspace`;
const WORKSPACE_HOME_PATH: string = '~/workspace';
const WORKSPACE_ENV1_PATH: string = '${HOME}/workspace';
const WORKSPACE_ENV2_PATH: string = '$HOME/workspace';
const ARCH: string = 'x64';

const FFX_REL_PATH_AUTO: string = 'tools/ffx';
const FFX_PATH_AUTO: string = `${WORKSPACE_PATH}/${FFX_REL_PATH_AUTO}`;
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
  private ffxPathAsAFile = { val: true };
  private ffxFake: sinon.SinonStubbedInstance<ffx.Ffx>;
  private ffxPathEvent = new vscode.EventEmitter<void>();
  private onSetFfxPath: vscode.Event<void>;
  private savedFfxPath: any = undefined;

  constructor(sandbox: SinonSandbox) {
    //this.sandbox = sandbox;
    this.log = sandbox.spy(vscode.window.createOutputChannel)('test_ffx');
    this.onSetFfxPath = this.ffxPathEvent.event;

    // stub vscode.workspace.workspaceFolders[]
    sandbox.stub(vscode.workspace, 'workspaceFolders').get(() => [
      { uri: { path: this.workspacePath } }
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
      update: (selection: string, value: any): Thenable<void> => {
        if (selection === 'ffxPath') {
          this.savedFfxPath = value;
        }
        return new Promise((resolve) => resolve());
      },
    });

    this.ffxFake = createStubInstance(ffx.Ffx);
    let pathEvent = this.ffxPathEvent;
    this.ffxFake.setFfxPath.callsFake(function (ffxPath: string | undefined) {
      pathEvent.fire();
    });
    sandbox.stub(ffx, 'Ffx').callsFake(() => {
      return this.ffxFake;
    });

    let ffxPathAFile = this.ffxPathAsAFile;
    sandbox.stub(fs.promises, 'stat').callsFake((path: fs.PathLike) => {
      let statFake = createStubInstance(fs.Stats);
      let verifyPathExists = () => {
        if (![FFX_PATH_1, FFX_PATH_2, FFX_PATH_AUTO].includes(path.toString())) {
          throw new TypeError(`ENOENT: no such file or directory, stat ${path}`);
        }
      };
      statFake.isFile.callsFake(() => {
        verifyPathExists();
        return ffxPathAFile.val;
      });
      return new Promise<fs.Stats>((resolve, reject) => {
        resolve(statFake);
      });
    });

    sandbox.stub(fs.promises, 'access').callsFake((path: fs.PathLike, mode?: number) => {
      return new Promise<void>((resolve, reject) => {
        if (![FFX_PATH_1, FFX_PATH_2, FFX_PATH_AUTO].includes(path.toString())) {
          throw new TypeError(`ENOENT: no such file or directory, stat ${path}`);
        }
        resolve();
      });
    });

    this.eventChangeFfxPath = new vscode.EventEmitter<vscode.ConfigurationChangeEvent>();
    sandbox.stub(vscode.workspace, 'onDidChangeConfiguration').get(
      () => this.eventChangeFfxPath.event);

    //define toolFinder in setup()
    this.toolFinder = undefined;
  }

  public getConfigurationSavedFfxPath() {
    return this.savedFfxPath;
  }

  public setFfxPathAsAFolder() {
    this.ffxPathAsAFile.val = false;
  }

  private makePathPromise(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.onSetFfxPath(() => {
        resolve();
      });
    });
  }

  public async setup(workspacePath: string, ffxPath: string) {
    let pathPromise = this.makePathPromise();
    this.ffxPath = ffxPath;
    this.workspacePath = workspacePath;
    this.toolFinder = new ToolFinder(this.log);
    await pathPromise;
  }

  public async setFfxPath(ffxPath: string) {
    let pathPromise = this.makePathPromise();
    this.ffxPath = ffxPath;
    this.eventChangeFfxPath.fire({
      affectsConfiguration: (section: string, scope?: any): boolean => {
        return section === `${CONFIG_ROOT_NAME}.${CONFIG_FFX_PATH}`;
      }
    });
    await pathPromise;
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
    it('Verify absolute path.', async () => {
      await workspace.setup('', FFX_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      await workspace.setFfxPath(FFX_PATH_ERR);
      assert.strictEqual(workspace.getFfxPath(), undefined);
    });

    it('Automatically set ffx path', async () => {
      // Test that ffxpath is auto-set to FFX_PATH_AUTO and the relative path saved in the
      // configuration.
      await workspace.setup(`${WORKSPACE_PATH}`, '');
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_AUTO);
      //assert.strictEqual(workspace.getConfigurationSavedFfxPath(), FFX_REL_PATH_AUTO);
    });

    it('Verify path is file', async () => {
      // Since the path is a folder, setting the path to FFX_PATH_2 will not work = undefined.
      workspace.setFfxPathAsAFolder();
      await workspace.setup('', FFX_HOME_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), undefined);
    });

    it('Verify home path.', async () => {
      await workspace.setup('', FFX_HOME_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      await workspace.setFfxPath(FFX_HOME_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);
    });

    it('Verify env home path.', async () => {
      await workspace.setup('', FFX_ENV1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_ENV1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      await workspace.setFfxPath(FFX_ENV2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_ENV2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify relative path.', async () => {
      await workspace.setup(`${WORKSPACE_PATH}`, FFX_REL1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_REL1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      await workspace.setFfxPath(FFX_REL2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_REL2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify complex path using: relative path, env vars & home dir.', async () => {
      await workspace.setup(`${WORKSPACE_PATH}`, FFX_MIX1_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_MIX1_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

      await workspace.setFfxPath(FFX_MIX2_PATH_1);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_MIX2_PATH_2);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
    });

    it('Verify env vars error in complex path.', async () => {
      await workspace.setup(`${WORKSPACE_PATH}`, FFX_ENV_ERR_1);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_2);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_3);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_4);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_5);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_6);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      // Positive example to verify test logic and that the value is not stucked.
      await workspace.setFfxPath(FFX_ENV_NO_ERR);
      assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

      await workspace.setFfxPath(FFX_ENV_ERR_7);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_8);
      assert.strictEqual(workspace.getFfxPath(), undefined);

      await workspace.setFfxPath(FFX_ENV_ERR_9);
      assert.strictEqual(workspace.getFfxPath(), undefined);
    });
  });
});
