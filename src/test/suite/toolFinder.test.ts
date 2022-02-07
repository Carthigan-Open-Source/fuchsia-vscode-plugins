// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as assert from 'assert';

// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from 'vscode';

import { ToolFinder } from '../../toolFinder';

const CONFIG_ROOT_NAME = "fuchsia";
const CONFIG_FFX_PATH = "ffxPath";
const HOME_PATH: string = "/usr/user1";
const WORKSPACE_PATH: string = `${HOME_PATH}/workspace`;
const WORKSPACE_HOME_PATH: string = `~/workspace`;
const WORKSPACE_ENV1_PATH: string = '${HOME}/workspace';
const WORKSPACE_ENV2_PATH: string = '$HOME/workspace';

class LoggerMock implements vscode.OutputChannel {
  name: string = ''; // needed by interface.

  append(value: string): void {}
  appendLine(value: string): void {}
  replace(value: string): void {
    throw new Error('Method not implemented.');
  }
  clear(): void {
    throw new Error('Method not implemented.');
  }
  show(preserveFocus?: boolean): void;
  show(column?: vscode.ViewColumn, preserveFocus?: boolean): void;
  show(column?: any, preserveFocus?: any): void {
    throw new Error('Method not implemented.');
  }
  hide(): void {
    throw new Error('Method not implemented.');
  }
  dispose(): void {
    throw new Error('Method not implemented.');
  }
}

class WorkspaceConfig implements vscode.WorkspaceConfiguration {
  private ffxPath: {value: string};
  constructor(ffxPath: {value: string}) {
    this.ffxPath = ffxPath;
  }
  readonly [key: string]: any;
  get<T>(section: string): T | undefined;
  get<T>(section: string, defaultValue: T): T;
  get(section: any, defaultValue?: any): string {
    if (section === `${CONFIG_FFX_PATH}`) {
      return this.ffxPath.value;
    }
    return 'INVALID_PATH';
  }
  has(section: string): boolean {
    throw new Error('Method not implemented.');
  }
  inspect<T>(section: string): any{
    throw new Error('Method not implemented.');
  }
  update(section: string, value: any, configurationTarget?: any,
    overrideInLanguage?: boolean): Thenable<void> {
    throw new Error('Method not implemented.');
  }
}

class WorkspaceMock {
  private toolFinder: ToolFinder;
  private log: LoggerMock;
  private ffxPath: {value: string};
  private eventEmitter : vscode.EventEmitter<vscode.ConfigurationChangeEvent>;

  constructor(workspacePath: string, ffxPath: string, env: NodeJS.ProcessEnv,
    validPaths: string[]) {
    this.log = new LoggerMock();

    let workspaceFolders: vscode.WorkspaceFolder[] = workspacePath.length === 0 ? [] : [{
      uri: {path: WORKSPACE_PATH} as any,
      name: '',
      index: 0
    }];

    this.ffxPath = {value: ffxPath};
    let config = new WorkspaceConfig(this.ffxPath);
    let getConfiguration = (section?: string, scope?: any) => config;

    this.eventEmitter = new vscode.EventEmitter<vscode.ConfigurationChangeEvent>();
    let onDidChangeConfiguration = this.eventEmitter.event;

    let existsSync = (path: any): boolean => validPaths.includes(path);

    this.toolFinder = new ToolFinder(this.log, workspaceFolders,
      getConfiguration, onDidChangeConfiguration, env, existsSync);
  }
  public setFfxPath(ffxPath: string) {
    this.ffxPath.value = ffxPath;
    this.eventEmitter.fire({
      affectsConfiguration: (section: string, scope?: any) : boolean =>  {
        return section === `${CONFIG_ROOT_NAME}.${CONFIG_FFX_PATH}`;
      }
    });
  }
  public getFfxPath() :  string | undefined {
    return this.toolFinder.getFfxPath();
  }
}

function setupToolFinder(log: vscode.OutputChannel,
  ffxPath: {value: string},
  event: vscode.Event<vscode.ConfigurationChangeEvent>,
  env: NodeJS.ProcessEnv) : ToolFinder {

  let config = new WorkspaceConfig(ffxPath);
  let getConfiguration = (section?: string, scope?: any) => config;

  let existsSync = (path: any): boolean => true;

  let toolFinder = new ToolFinder(log, [], getConfiguration, event, env, existsSync);

  return toolFinder;
}

const ARCH: string = `x64`;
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

function setup(workspacePath: string, ffxPat: string) {
  let env = {
    'HOME': HOME_PATH, // eslint-disable-line @typescript-eslint/naming-convention
    'ARCH': ARCH, // eslint-disable-line @typescript-eslint/naming-convention
  };

  return new WorkspaceMock(workspacePath,
    ffxPat,
    env,
    [FFX_PATH_1, FFX_PATH_2]
  );
}

suite('ToolFinder tests', () => {
  vscode.window.showInformationMessage('Start all tests.');

  test('Verify absolute path.', async () => {
    let workspace = setup('', FFX_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

    workspace.setFfxPath(FFX_PATH_ERR);
    assert.strictEqual(workspace.getFfxPath(), undefined);
  });

  test('Verify home path.', async () => {
    let workspace = setup('', FFX_HOME_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

    workspace.setFfxPath(FFX_HOME_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);
  });

  test('Verify env home path.', async () => {
    let workspace = setup('', FFX_ENV1_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_ENV1_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

    workspace.setFfxPath(FFX_ENV2_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_ENV2_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
  });

  test('Verify relative path.', async () => {
    let workspace = setup(`${WORKSPACE_PATH}`, FFX_REL1_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_REL1_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

    workspace.setFfxPath(FFX_REL2_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_REL2_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
  });

  test('Verify complex path using: relative path, env vars & home dir.', async () => {
    let workspace = setup(`${WORKSPACE_PATH}`, FFX_MIX1_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_MIX1_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);

    workspace.setFfxPath(FFX_MIX2_PATH_1);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_1);

    workspace.setFfxPath(FFX_MIX2_PATH_2);
    assert.strictEqual(workspace.getFfxPath(), FFX_PATH_2);
  });

  test('Verify env vars error in complex path.', async () => {
    let workspace = setup(`${WORKSPACE_PATH}`, FFX_ENV_ERR_1);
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