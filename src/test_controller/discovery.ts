// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import * as logger from '../logger';
import {
  TestController,
  TestItem,
} from 'vscode';
import { Setup } from '../extension';
import { FuchsiaTestData } from './test_data';
import { Fx } from '../fx';

/**
 * Adds a `refreshHandler` and `resolveHandler` to a given `TestController`.
 */
export function setUpTestControllerDiscovery(controller: TestController, setup: Setup) {
  const testcaseDiscoveryQueue = TestcaseDiscoveryQueue.create(controller, setup.fx);
  controller.refreshHandler = async () => {
    // TODO(https://fxbug.dev/441360934): Re-enable watching when file watchers are properly managed.
    await discoverTests(controller, /*watch=*/ false);
  };

  controller.resolveHandler = async (testItem?: TestItem) => {
    if (!testItem) {
      // TODO(https://fxbug.dev/441360934): Re-enable watching when file watchers are properly managed.
      await discoverTests(controller, /*watch=*/ false);
    } else {
      await testcaseDiscoveryQueue.discover(testItem);
    }
  };
}

type DiscoverTestCasesFn = (
  controller: vscode.TestController,
  fx: Fx,
  testItem: vscode.TestItem
) => Promise<void>;

/**
 * Manages a queue of pending `TestItem` discovery requests, allowing retries and batched background
 * processing.
 *
 * Why this is needed:
 * VSCode treats `TestController.resolveHandler` `reject()` the same as `resolve()`.
 * The `resolveHandler` also won't be reinvoked/retried against the same `TestItem` if the user
 * collapses/re-expands the `TestItem` that failed to discover.
 * Practically this means throwing/`reject()`-ing during a `TestItem` discovery will silently fail,
 * resulting in an empty list of test cases with no way to recover.
 *
 * How `TestcaseDiscoveryQueue` helps:
 * Rather than propagating `reject()` from `discoverTestCases()` up to
 * `TestController.resolveHandler`, we display an error toast notification allowing users to retry
 * discovery across all failed `TestItem` discoveries and defer `resolve()`-ing to a future
 * `TestcaseDiscoveryQueue.discover()` attempt.
 * Batching `TestItem` discovery requests helps avoid duplicate error toast notifications.
 */
export class TestcaseDiscoveryQueue {
  private queue: [TestItem, () => void][] = [];

  // If this is `true`, any discoveries pushed onto `this.queue` will be picked up by the current
  // discovery background task.
  private isDiscoveringFromQueue: boolean = false;

  private constructor(
    private readonly controller: vscode.TestController,
    private readonly fx: Fx,
    private readonly discoverTestCasesFn: DiscoverTestCasesFn
  ) {}

  static create(controller: vscode.TestController, fx: Fx) {
    return new TestcaseDiscoveryQueue(controller, fx, discoverTestCases);
  }

  static createForTesting(
    controller: vscode.TestController,
    fx: Fx,
    discoverTestCasesFn: DiscoverTestCasesFn
  ) {
    return new TestcaseDiscoveryQueue(controller, fx, discoverTestCasesFn);
  }

  /**
   * Enqueues a new `TestItem` to be discovered, returning a `Promise` that never rejects and only
   * resolves when the test cases on `TestItem` are discovered.
   *
   * Discovery on all incomplete `TestItem`s are triggered, if needed.
   *
   * @param testItem The `TestItem` to discover.
   * @returns A promise that never rejects and will be resolved eventually when the test cases on
   *   `TestItem` are discovered successfully.
   */
  discover(testItem: TestItem): Promise<void> {
    return new Promise(resolve => {
      this.queue.push([testItem, resolve]);
      void this.discoverFromQueue();
    });
  }

  /**
   * Performs a concurrency-safe batched discovery attempt across all `TestItem`s in `this.queue` in
   * the background.
   *
   * Any errors will result in a error toast notification, allowing `discoverFromQueue()` to be
   * reattempted.
   *
   * @returns A promise that resolves when discovery is attempted for each item in `this.queue`.
   */
  private async discoverFromQueue(): Promise<void> {
    if (this.isDiscoveringFromQueue) {
      return;
    }

    // Setting `this.isDiscoveringFromQueue = true`
    // ** synchronously after `this.queue.push()` in `discover()` **
    // helps us no-op/avoid duplicate `discoverFromQueue()` background tasks.
    this.isDiscoveringFromQueue = true;

    // Critical section.
    const failedDiscoveries: [TestItem, () => void][] = [];
    for (const [testItem, discoveredCallback] of this.queue) {
      try {
        await this.discoverTestCasesFn(this.controller, this.fx, testItem);
        discoveredCallback();
      } catch {
        failedDiscoveries.push([testItem, discoveredCallback]);
      }
    }
    this.queue = failedDiscoveries;

    // Setting `this.isDiscoveringFromQueue = false`
    // ** synchronously after the for-of loop completes **
    // allows `discover()` to trigger another meaningful `discoverFromQueue()` in the background
    // whenever the test item added by `this.queue.push()` won't be picked up by the above for-of
    // loop.
    this.isDiscoveringFromQueue = false;

    // All of the following code must be safe to run concurrently with another `discoverFromQueue()`
    // background task.
    if (failedDiscoveries.length) {
      const presentErrorToast = async () => {
        const choice = await vscode.window.showErrorMessage(
          'Failed to discover some test cases.',
          'Retry',
          'Show Logs',
          'Dismiss',
        );

        switch (choice) {
          case 'Retry':
            void this.discoverFromQueue();
            break;
          case 'Show Logs':
            logger.show();
            // Give the user a way to Retry testcase discovery.
            void presentErrorToast();
            break;
        }
      };
      void presentErrorToast();
    }
  }
}

/**
 * search the workspace for Fuchsia tests
 * We look at the `.fx-build-dir` file to find the build directory. Inside the build
 * directory, we look for the `tests.json` file.
 */
async function discoverTests(controller: TestController, watch: boolean = true) {
  if (!vscode.workspace.workspaceFolders) {
    return [];
  }

  return await Promise.all(
    vscode.workspace.workspaceFolders.map(async (workspaceFolder: vscode.WorkspaceFolder) => {
      /**
       * read test items from the given test.json file.
       */
      async function scanTestsJson(uri: vscode.Uri) {
        // Remove the old items.
        controller.items.forEach(item => controller.items.delete(item.id));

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
          const relativePath = testData.relativePath;
          const uri = relativePath ?
            vscode.Uri.joinPath(workspaceFolder.uri, relativePath) : undefined;
          const testItem = controller.createTestItem(testData.name, testData.prettyName, uri);
          if (testData.os === 'fuchsia') {
            testItem.tags = [new vscode.TestTag('FuchsiaTest')];
            testItem.canResolveChildren = true;
          }
          controller.items.add(testItem);
        }
      }

      /**
       * watch for a tests.json file in the given build directory.
       */
      async function scanBuildDir(uri: vscode.Uri) {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const content = new TextDecoder().decode(bytes).trim();

        const testsJsonFilePath = `${content}/tests.json`;
        const pattern = new vscode.RelativePattern(workspaceFolder, testsJsonFilePath);
        if (watch) {
          const watcher = vscode.workspace.createFileSystemWatcher(pattern);
          watcher.onDidCreate(uri => scanTestsJson(uri));
          watcher.onDidChange(uri => scanTestsJson(uri));
          // TODO: Dispose of this watcher when the build directory changes or workspace closes.
        }
        const testsJsonFile = vscode.Uri.joinPath(workspaceFolder.uri, testsJsonFilePath);
        // TODO: We need to remove all the test items when this file is deleted.
        try {
          await scanTestsJson(testsJsonFile);
        } catch (ex) {
          // The tests.json file doesn't exist yet.
          logger.debug(`Unable to scan tests.json: ${ex}`);
        }
      }

      const fxBuildDirFileName = '.fx-build-dir';
      if (watch) {
        const pattern = new vscode.RelativePattern(workspaceFolder, fxBuildDirFileName);
        const watcher = vscode.workspace.createFileSystemWatcher(pattern);
        watcher.onDidCreate(uri => scanBuildDir(uri));
        watcher.onDidChange(uri => scanBuildDir(uri));
        // TODO: Dispose of this watcher when the workspace folder is removed.
      }
      // TODO: We need to remove all the test items when this file is deleted.
      const fxBuildDirFile = vscode.Uri.joinPath(workspaceFolder.uri, fxBuildDirFileName);
      try {
        await scanBuildDir(fxBuildDirFile);
      } catch (ex) {
        // The .fx-build-dir file doesn't exist yet.
        logger.debug(`Unable to scan .fx-build-dir: ${ex}`);
      }
    })
  );
}

/**
 * discover the test cases within a given test item
 * We use `fx test --list` to enumerate the test cases.
 */
export async function discoverTestCases(controller: TestController, fx: Fx, testItem: TestItem) {
  const args = ['test', '--logpath=-', '--list', testItem.id];
  let error: boolean = false;
  logger.info(`Running command: ${JSON.stringify(['fx', ...args])}`, 'discoverTestCases');
  const process = fx.runJsonStreaming(args, (object: any) => {
    const testCaseNames = object?.payload?.enumerate_test_cases?.test_case_names;
    // Skip irrelevant JSON results.
    if (!testCaseNames) {
      return;
    }
    if (!Array.isArray(testCaseNames)) {
      logger.error(
        `Invalid test_case_names field: ${JSON.stringify(testCaseNames)}`,
        'discoverTestCases',
      );
      error = true;
      return;
    }
    for (const testCaseName of testCaseNames) {
      if (typeof testCaseName !== 'string') {
        logger.error(
          `Invalid test_case_names array entry: ${JSON.stringify(testCaseName)}`,
          'discoverTestCases',
        );
        error = true;
        return;
      }
      if (testItem.children.get(testCaseName)) {
        continue;
      }
      const testCaseItem = controller.createTestItem(testCaseName, testCaseName, testItem.uri);
      if (testItem.tags.some(tag => tag.id === 'FuchsiaTest')) {
        testCaseItem.tags = [new vscode.TestTag('FuchsiaTest')];
      }
      testItem.children.add(testCaseItem);
    }
  });

  const exitCode = await process.exitCode;
  if (exitCode !== 0) {
    logger.error(`fx exited with code ${exitCode}`, 'discoverTestCases');
    error = true;
  }

  if (error) {
    throw new Error(
      'Test case discovery failed due to a non-zero exit code or JSON parsing error.'
    );
  }
}
