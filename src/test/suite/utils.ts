// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import type * as child_process from 'child_process'; // needed b/c we require below
import {SpawnOptions} from 'child_process';

import { EventEmitter } from 'events';
import { SinonSandbox, SinonStub } from 'sinon';
import { Readable } from 'stream';
import * as vscode from 'vscode';

/**
 * Waits for a single macrotask to complete on the macrotask event loop.
 *
 * Since the event queue is deterministic, waiting for macrotasks to complete
 * (when possible) is less flaky than waiting for a time duration to finish.
 *
 * Use like this:
 * ```
 * async (): Promise<void> => {
 *   let completed = false;
 *   setTimeout(() => completed = true);
 *   await macroTask();
 *   assert.ok(completed)
 * }
 * ```
 *
 * @returns a promise that will resolve after the macrotask completes.
 */
export async function macrotask(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve));
}

/**
 * Runs a given `task` with a separate timeout budget from the overall test's
 * timeout budget.
 *
 * @param test The test's `this` object.
 * @param task A promise to run with a separate timeout budget.
 * @param timeout The separate timeout budget for `task`. If `null` it is
 *   unlimited.
 * @returns A promise wrapping `task` which has a separate timeout from the
 *   overall test's timeout.
 */
export async function separateTimeoutBudget<T>(
  test: Mocha.Context,
  task: Thenable<T>,
  timeout: number | null
): Promise<T> {
  const testTimeout = test.timeout();
  test.timeout(0);
  const initial = Date.now();
  const taskDeadline = timeout === null ? [] : [
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Task timeout budget ${timeout} exceeded.`)), timeout)
    )
  ];
  const result = await Promise.race([
    task,
    ...taskDeadline,
  ]);
  test.timeout(testTimeout + Date.now() - initial);
  return result;
}

/**
 * Runs a given `task` without contributing to the overall test's timeout
 * budget.
 *
 * Equivalent to `separateTimeoutBudget(test, task, null)`.
 *
 * @param test The test's `this` object.
 * @param task A promise to run without contributing to test timeout.
 * @returns A promise wrapping `task` which does not contribute to the test's
 *   overall timeout.
 */
export function noTimeout<T>(test: Mocha.Context, task: Thenable<T>): Promise<T> {
  return separateTimeoutBudget(test, task, null);
}

/**
 * Creates a fake child process.
 * @returns the child process object.
 */
export function createFakeChildProcess() {
  let spawnEvent: child_process.ChildProcess = new EventEmitter() as child_process.ChildProcess;
  spawnEvent.stdout = new EventEmitter() as Readable;
  spawnEvent.stderr = new EventEmitter() as Readable;
  spawnEvent.kill = (signal?: number | undefined) => {
    spawnEvent.emit('exit', signal);
    spawnEvent.emit('close', signal);
    return true;
  };
  return spawnEvent;
}

/// Class which creates a stubbed out child_process.spawn.
export class StubbedSpawn {
  public spawnEvent: child_process.ChildProcess;
  public spawnStubInfo: SinonStub<[command: string, args: readonly string[],
    options: child_process.SpawnOptions], child_process.ChildProcess>;

  constructor(sandbox: SinonSandbox) {
    this.spawnEvent = createFakeChildProcess();

    // esm imports are *supposed* to be read-only, so use old-school
    // imports.  this is a teeensy bit janky, but we're on thin
    // ice with runtime stubs anyway.  we should prob use something
    // like jest or esbuild's module-replacing functionality
    const mutableChildProcess = require('child_process');
    this.spawnStubInfo = sandbox.
      stub(mutableChildProcess, 'spawn').
      returns(this.spawnEvent) as
      SinonStub<[
        command: string,
        args: readonly string[],
        options: child_process.SpawnOptions],
        child_process.ChildProcess>;
  }

  get stdout(): EventEmitter {
    return this.spawnEvent.stdout!;
  }
}

export type MockedFfxInvocation = {
  args: string[];
  output: (string | Error | Object);
};

/**
 * Mocks a sequence of expected ffx commands and their outputs.
 *
 * All command executions will be captured by this mock.
 * Non-ffx commands will immediately exit with code 0 and be included in the
 * list of `actualInvocations`.
 * Mismatching ffx commands will emit a warning, exit with code 1, and be
 * included in the list of `actualInvocations.
 *
 * Example usage:
 * ```
 * const mockFfx = (...ffxInvocations: MockedFfxInvocation[]) => setupMockFfx(
 *   stubbedSpawn,
 *   TEST_CWD,
 *   TEST_FFX,
 *   ffxInvocations,
 * );
 *
 * const {actualInvocations, expectedInvocations} = mockFfx(
 *   {
 *     'args': ['--target', 'sample-device', 'target', 'reboot'],
 *     'output': 'restarted sample-device',
 *   },
 *   {
 *     'args': ['--target', 'sample-device', 'target', 'wait', '-t', '300'],
 *     'output': new Error(errorMessage),
 *   },
 *   {
 *     'args': ['--machine', 'json', 'target', 'list'],
 *     'output': [
 *       {'nodename': 'sample-device', 'rcs_state': 'N'},
 *     ],
 *   },
 * );
 *
 * const ffx = new Ffx(TEST_CWD, TEST_FFX);
 * ffx.targetDevice = SAMPLE_DEVICE;
 *
 * await assert.rejects(
 *   () => ffx.rebootTarget(),
 *   new Error(`ffx returned with non-zero exit code 1: ${errorMessage}`),
 * );
 *
 * assert.deepStrictEqual(actualInvocations, expectedInvocations);
 * ```
 *
 * @param stubbedSpawn: A StubbedSpawn instance.
 * @param cwd: The expected working directory that ffx commands are run in.
 * @param ffxPath: The expected ffx binary path to call.
 * @param ffxInvocations an array of objects with the following properties:
 *   args: An array of ffx arguments to match against.
 *   output: A string or object to be serialized (for stdout), or an Error
 *     which message will be emitted for stderr. The former will mock exit
 *     code 0 whereas the latter will mock exit code 1.
 * @returns an object with the following properties:
 *   actualInvocations: An array of string arrays representing the commands
 *     that were run.
 *   expectedInvocations: An array of string arrays mapped from the input
 *     `ffxInvocations` `args`.
 *   singleCommandDuration: A promise that can be `awaited` to wait for a
 *     single ffx command execution macrotask to complete.
 *     This is useful for getter/setter tests in which test code cannot await
 *     getter/setter side-effects involving ffx command execution.
 */
export function setupMockFfx(
  stubbedSpawn: StubbedSpawn,
  cwd: string,
  ffxPath: string,
  ffxInvocations: MockedFfxInvocation[]
): {
  actualInvocations: string[][],
  expectedInvocations: string[][],
  singleCommandDuration: () => Promise<void>
} {
  const ANALYTICS_FLAG = ['--config', 'fuchsia.analytics.ffx_invoker=vscode-fuchsia'];
  const expectedInvocations = ffxInvocations.map(inv => [ffxPath, ...ANALYTICS_FLAG, ...inv.args]);
  const actualInvocations: string[][] = [];
  let idx = 0;
  stubbedSpawn.spawnStubInfo.callsFake((
    command: string,
    args: readonly string[],
    options: SpawnOptions
  ) => {
    // Push onto macrotask queue since we need time for ffx to add listeners
    // for `.on('data')` and `.on('close')`, which may be deferred onto the
    // microtask queue when invoked within an `async` function context.
    //
    // Add a 10ms delay to better simulate real-world execution.
    //
    // For getter/setter tests in which test code cannot await getter/setter
    // side-effects involving ffx command execution you can use
    // `await mockFfxResult.singleCommandDuration()` to wait for a single ffx
    // command execution macrotask to complete.
    // Note: This alone is insufficient if the getter/setter chains a command
    // execution macrotask with other macrotasks in series.
    // In this case, test code will need to await multiple
    // `singleCommandDuration()` and/or `macrotask()` in series.
    setTimeout(() => {
      if (command !== ffxPath) {
        console.warn(`[mockFfx] Ignoring non-ffx command ${command}, ${args}, ${options}`);
        stubbedSpawn.spawnEvent.kill(0);
        return;
      }

      actualInvocations.push([command, ...args]);
      const [expectedArgs, nextOutput] = [
        expectedInvocations[idx]?.slice(1),
        ffxInvocations[idx]?.output,
      ];
      idx++;
      if (JSON.stringify(expectedArgs) !== JSON.stringify(args) || options.cwd !== cwd) {
        const errmsg = `[mockFfx] Unexpected call to ffx.
Expected invocations:\n${expectedInvocations.join('\n')}, CWD=${cwd}
Actual invocations:\n${actualInvocations.join('\n')}, CWD=${options.cwd}`;
        console.error(errmsg);
        stubbedSpawn.spawnEvent.stderr?.emit('data', JSON.stringify(errmsg));
        stubbedSpawn.spawnEvent.kill(1);
        return;
      }

      if (nextOutput instanceof Error) {
        stubbedSpawn.spawnEvent.stderr?.emit('data', nextOutput.message);
        stubbedSpawn.spawnEvent.kill(1);
      } else if (typeof nextOutput === 'string') {
        stubbedSpawn.spawnEvent.stdout?.emit('data', nextOutput);
        stubbedSpawn.spawnEvent.kill(0);
      } else {
        stubbedSpawn.spawnEvent.stdout?.emit('data', JSON.stringify(nextOutput));
        stubbedSpawn.spawnEvent.kill(0);
      }
    }, 10);
    return stubbedSpawn.spawnEvent;
  });

  return {
    actualInvocations,
    expectedInvocations,
    singleCommandDuration: () => new Promise(resolve => setTimeout(resolve, 10)),
  };
};

/**
 * Wait for an event to trigger.
 *
 * Optionally, wait for an event with a specific condition
 * (won't fail, will just keep waiting).
 *
 * ```
 * let change = await anEventOf(vscode.workspace.onDidChangeConfiguration);
 * if (change.affectsConfiguration("fuchsia.ffxPath") { }
 * ```
 */
export function anEventOf<T>(onEvent: vscode.Event<T>, onlyWhen?: (evt: T) => boolean): Promise<T> {
  return new Promise((resolve) => {
    const handler = onEvent((evt) => {
      if (!onlyWhen || onlyWhen(evt)) {
        handler.dispose(); // don't fire again
        resolve(evt);
      }
    });
  });
}
