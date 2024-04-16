// Copyright 2024 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import {
  TestController,
  TestItem,
} from 'vscode';
import { Setup } from '../extension';

/**
 * register the test controller and related commands
 */
export function setUpTestController(ctx: vscode.ExtensionContext, setup: Setup) {
  const controller = vscode.tests.createTestController('fuchsiaTests', 'Fuchsia Tests');
  ctx.subscriptions.push(controller);

  controller.resolveHandler = async (testItem?: TestItem) => {
    if (!testItem) {
      await discoverTests(controller);
    }
  };
}

class FuchsiaTestData {
  constructor(
    readonly label: string,
    readonly name: string,
    readonly packageLabel: string,
    readonly packageUrl: string,
  ) { }

  get prettyName() {
    const FUCHSIA_PKG_PREFIX = 'fuchsia-pkg://fuchsia.com/';
    let prettyName = this.name;
    if (prettyName.startsWith(FUCHSIA_PKG_PREFIX)) {
      prettyName = prettyName.slice(FUCHSIA_PKG_PREFIX.length);
    }
    prettyName = prettyName.replace('#meta/', ' · ');
    const CM_SUFFIX = '.cm';
    if (prettyName.endsWith(CM_SUFFIX)) {
      prettyName = prettyName.slice(0, -CM_SUFFIX.length);
    }
    return prettyName;
  }

  get uri() {
    return vscode.Uri.parse(this.packageUrl);
  }

  static fromJSON(object: any): FuchsiaTestData | null {
    const label = object['label'];
    if (typeof label !== 'string') {
      return null;
    }
    const name = object['name'];
    if (typeof name !== 'string') {
      return null;
    }
    const packageLabel = object['package_label'];
    if (typeof packageLabel !== 'string') {
      return null;
    }
    const packageUrl = object['package_url'];
    if (typeof packageUrl !== 'string') {
      return null;
    }
    return new FuchsiaTestData(label, name, packageLabel, packageUrl);
  }
}

/**
 * test data associated with each test item
 * The VS Code docs recommend this approach rather than trying to subclass TestItem.
 */
const testDataMap = new WeakMap<vscode.TestItem, FuchsiaTestData>();

/**
 * search the workspace for Fuchsia tests
 * We look at the `.fx-build-dir` file to find the build directory. Inside the build
 * directory, we look for the `tests.json` file.
 */
async function discoverTests(controller: TestController) {
  if (!vscode.workspace.workspaceFolders) {
    return [];
  }

  return await Promise.all(
    vscode.workspace.workspaceFolders.map(async (workspaceFolder: vscode.WorkspaceFolder) => {
      async function scanTestsJson(uri: vscode.Uri) {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const content = new TextDecoder().decode(bytes);
        const tests = JSON.parse(content);
        for (const testDescriptor of tests) {
          const test = testDescriptor.test;
          if (!test) {
            continue;
          }
          const testData = FuchsiaTestData.fromJSON(test);
          if (!testData) {
            continue;
          }
          if (controller.items.get(testData.name)) {
            continue;
          }
          const testItem = controller.createTestItem(testData.name, testData.prettyName,
            testData.uri);
          testDataMap.set(testItem, testData);
          controller.items.add(testItem);
        }
      }

      async function scanBuildDir(uri: vscode.Uri) {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const content = new TextDecoder().decode(bytes).trim();

        const pattern = new vscode.RelativePattern(workspaceFolder, `${content}/tests.json`);
        const watcher = vscode.workspace.createFileSystemWatcher(pattern);
        watcher.onDidCreate(uri => scanTestsJson(uri));
        watcher.onDidChange(uri => scanTestsJson(uri));
        // TODO: We need to remove all the test items when this file is deleted.
        for (const file of await vscode.workspace.findFiles(pattern)) {
          await scanTestsJson(file);
        }
      }

      const pattern = new vscode.RelativePattern(workspaceFolder, '.fx-build-dir');
      const watcher = vscode.workspace.createFileSystemWatcher(pattern);
      watcher.onDidCreate(uri => scanBuildDir(uri));
      watcher.onDidChange(uri => scanBuildDir(uri));
      // TODO: We need to remove all the test items when this file is deleted.
      for (const file of await vscode.workspace.findFiles(pattern)) {
        await scanBuildDir(file);
      }
    })
  );
}
