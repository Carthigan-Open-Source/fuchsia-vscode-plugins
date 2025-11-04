// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import {createSandbox} from 'sinon';

import {Fx} from '../../../fx';
import {TestcaseDiscoveryQueue} from '../../../test_controller/discovery';

import {macrotask, MockedCommandInvocation, MOCKED_COMMAND_DURATION, setupMockedCommand, StubbedSpawn} from '../utils';
import {Logger, initLogger} from '../../../logger';
import {Ffx} from '../../../ffx';

describe('TestcaseDiscoveryQueue', function() {
  const sandbox = createSandbox();
  const TEST_CWD = '/path/to/workspace';
  let stubbedSpawn: StubbedSpawn;
  let controller: vscode.TestController;
  let fx: Fx;

  this.beforeEach(function() {
    stubbedSpawn = new StubbedSpawn(sandbox);
    controller = vscode.tests.createTestController('TestcaseDiscoveryQueue', 'TestcaseDiscoveryQueue');
    const log = vscode.window.createOutputChannel('test_controller.test', { log: true });
    initLogger(log);
    const ffx = new Ffx(TEST_CWD);
    fx = new Fx(TEST_CWD, ffx);
  });

  this.afterEach(function() {
    controller.dispose();
    sandbox.restore();
  });

  const mockCommands = (...commandInvocations: MockedCommandInvocation[]) => setupMockedCommand(
    stubbedSpawn,
    TEST_CWD,
    commandInvocations,
  );

  describe('#discover', function() {
    it('resolves if no tests are discovered', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: {},
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      await queue.discover(testItem);

      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('populates a TestItem', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'BarTest.testA',
                  'BarTest.testB',
                  'BarTest.testC',
                ]
              }
            }
          },
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'bar');

      await queue.discover(testItem);

      assert.strictEqual(testItem.children.size, 3);
      assert.ok(testItem.children.get('BarTest.testA'));
      assert.ok(testItem.children.get('BarTest.testB'));
      assert.ok(testItem.children.get('BarTest.testC'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('populates independent TestItem discovery requests', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'FooTest.testCase',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'BarTest.testCase',
                ]
              }
            }
          },
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');

      await queue.discover(fooTestItem);
      await queue.discover(barTestItem);

      assert.strictEqual(fooTestItem.children.size, 1);
      assert.ok(fooTestItem.children.get('FooTest.testCase'));
      assert.strictEqual(barTestItem.children.size, 1);
      assert.ok(barTestItem.children.get('BarTest.testCase'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('populates varied concurrent TestItem discovery requests', async function() {
      const INITIAL_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/initial_discovery.cm';
      const SYNCHRONOUS_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/synchronous_discovery.cm';
      const MICROTASK_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/microtask_discovery.cm';
      const MACROTASK_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/macrotask_discovery.cm';
      const TIMED_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/timed_discovery.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', INITIAL_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'InitialDiscovery.testCase',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', SYNCHRONOUS_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'SynchronousDiscovery.testCase',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', MICROTASK_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'MicrotaskDiscovery.testCase',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', MACROTASK_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'MacrotaskDiscovery.testCase',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', TIMED_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'TimedDiscovery.testCase',
                ]
              }
            }
          },
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const initialTestItem = controller.createTestItem(INITIAL_TEST_URL, 'initial');
      const synchronousTestItem = controller.createTestItem(SYNCHRONOUS_TEST_URL, 'synchronous');
      const microtaskTestItem = controller.createTestItem(MICROTASK_TEST_URL, 'microtask');
      const macrotaskTestItem = controller.createTestItem(MACROTASK_TEST_URL, 'macrotask');
      const timedTestItem = controller.createTestItem(TIMED_TEST_URL, 'timed');

      const discovered = {
        initial: false,
        synchronous: false,
        microtask: false,
        macrotask: false,
        timed: false,
      };

      // Test synchronous concurrent discovery requests.
      void queue.discover(initialTestItem).then(() => discovered.initial = true);
      void queue.discover(synchronousTestItem).then(() => discovered.synchronous = true);

      // Wait for the `initial` discovery to complete; keep the `synchronous` one in the queue.
      await singleCommandDuration();
      assert.deepStrictEqual(
        discovered,
        {initial: true, synchronous: false, microtask: false, macrotask: false, timed: false},
      );
      assert.strictEqual(initialTestItem.children.size, 1);
      assert.ok(initialTestItem.children.get('InitialDiscovery.testCase'));

      // Test concurrent discovery request after 1 microtask.
      await Promise.resolve();
      void queue.discover(microtaskTestItem).then(() => discovered.microtask = true);

      // Wait for the `synchronous` discovery to complete; keep the `microtask` one in the queue.
      await singleCommandDuration();
      assert.deepStrictEqual(
        discovered,
        {initial: true, synchronous: true, microtask: false, macrotask: false, timed: false},
      );
      assert.strictEqual(synchronousTestItem.children.size, 1);
      assert.ok(synchronousTestItem.children.get('SynchronousDiscovery.testCase'));

      // Test concurrent discovery request after 1 macrotask.
      await macrotask();
      const macrotaskPromise = queue.discover(macrotaskTestItem)
        .then(() => discovered.macrotask = true);

      // Wait for the `microtask` discovery to complete; keep the `macrotask` one in the queue.
      await singleCommandDuration();
      assert.deepStrictEqual(
        discovered,
        {initial: true, synchronous: true, microtask: true, macrotask: false, timed: false},
      );
      assert.strictEqual(microtaskTestItem.children.size, 1);
      assert.ok(microtaskTestItem.children.get('MicrotaskDiscovery.testCase'));

      // Test concurrent discovery request halfway through command execution.
      await new Promise(resolve => setTimeout(resolve, MOCKED_COMMAND_DURATION / 2));
      void queue.discover(timedTestItem).then(() => discovered.timed = true);

      // Wait for the `macrotask` discovery to complete; keep the `timed` one in the queue.
      await macrotaskPromise;
      assert.deepStrictEqual(
        discovered,
        {initial: true, synchronous: true, microtask: true, macrotask: true, timed: false},
      );
      assert.strictEqual(macrotaskTestItem.children.size, 1);
      assert.ok(macrotaskTestItem.children.get('MacrotaskDiscovery.testCase'));

      // Wait for the `timed` discovery to complete; the discovery queue should be empty now.
      await singleCommandDuration();
      assert.deepStrictEqual(
        discovered,
        {initial: true, synchronous: true, microtask: true, macrotask: true, timed: true},
      );
      assert.strictEqual(timedTestItem.children.size, 1);
      assert.ok(timedTestItem.children.get('TimedDiscovery.testCase'));

      // Check whether `TestcaseDiscoveryQueue` makes any extra unnecessary `fx` invocations.
      await singleCommandDuration();
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('issues a notification without resolving if fx test errors', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: new Error('{}'),
        },
      );
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .resolves('Dismiss' as any);

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      let discoverDidResolve = false;
      void queue.discover(testItem).then(() => {
        discoverDidResolve = true;
      });
      // Wait for `fx test --list` complete and propagate up to `queue.discover()`.
      await singleCommandDuration();

      assert.ok(stubShowErrorMessage.calledOnce);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('ignores irrelevant JSON objects', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const MOCK_FX_JSON_OUTPUTS = [
        undefined,
        true,
        {},
        {
          payload: -1,
        },
        {
          payload: {},
        },
        {
          payload: {
            // eslint-disable-next-line @typescript-eslint/naming-convention
            enumerate_test_cases: 'invalid',
          },
        },
        {
          payload: {
            // eslint-disable-next-line @typescript-eslint/naming-convention
            enumerate_test_cases: [],
          },
        },
        {
          payload: {
            // eslint-disable-next-line @typescript-eslint/naming-convention
            enumerate_test_cases: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              test_case_names: [],
            },
          },
        },
        {
          payload: {
            // eslint-disable-next-line @typescript-eslint/naming-convention
            enumerate_test_cases: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              test_case_names: ['FooTest.testA'],
            },
          },
        },
      ];
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: MOCK_FX_JSON_OUTPUTS.map(obj => JSON.stringify(obj)).join('\n'),
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      await queue.discover(testItem);

      assert.strictEqual(testItem.children.size, 1);
      assert.ok(testItem.children.get('FooTest.testA'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('deduplicates test cases', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: JSON.stringify({
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: ['FooTest.testA', 'FooTest.testB'],
              },
            },
          }) + '\n' + JSON.stringify({
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: ['FooTest.testB', 'FooTest.testC'],
              },
            },
          }),
        },
      );

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      await queue.discover(testItem);

      assert.strictEqual(testItem.children.size, 3);
      assert.ok(testItem.children.get('FooTest.testA'));
      assert.ok(testItem.children.get('FooTest.testB'));
      assert.ok(testItem.children.get('FooTest.testC'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('counts as an error if test_case_names is the wrong type', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: {
                  fooTest: TEST_URL
                }
              }
            }
          },
        },
      );
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .resolves('Dismiss' as any);

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      let discoverDidResolve = false;
      void queue.discover(testItem).then(() => {
        discoverDidResolve = true;
      });
      await singleCommandDuration();

      assert.ok(stubShowErrorMessage.calledOnce);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('counts as an error if test_case_names entries are the wrong type', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  123,
                ]
              }
            }
          },
        },
      );
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .resolves(undefined);

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      let discoverDidResolve = false;
      void queue.discover(testItem).then(() => {
        discoverDidResolve = true;
      });
      await singleCommandDuration();

      assert.ok(stubShowErrorMessage.calledOnce);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('shows error logs if the user clicks show logs', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: new Error('{}'),
        },
      );
      const CHOICES = ['Show Logs'];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => resolve(CHOICES.shift() as any)));
      const spyLoggerShow = sandbox.spy(Logger.prototype, 'show');

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      void queue.discover(testItem);
      // Wait for `fx test --list` complete and propagate up to `queue.discover()`.
      await singleCommandDuration();

      assert.strictEqual(stubShowErrorMessage.callCount, 2);
      assert.ok(spyLoggerShow.calledOnce);
      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('reattempts a discovery and fails again', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: new Error('{}'),
        },
      );
      const CHOICES = ['Retry'];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => resolve(CHOICES.shift() as any)));

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      let discoverDidResolve = false;
      void queue.discover(testItem).then(() => {
        discoverDidResolve = true;
      });
      // Wait for both discovery failures to complete.
      await singleCommandDuration();
      await singleCommandDuration();

      assert.strictEqual(stubShowErrorMessage.callCount, 2);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(testItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('issues one notification when multiple TestItems fail in a batch', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: new Error('{}'),
        },
      );
      const spyShowErrorMessage = sandbox.spy(vscode.window, 'showErrorMessage');

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');

      let discoverDidResolve = false;
      void queue.discover(fooTestItem).then(() => {
        discoverDidResolve = true;
      });
      void queue.discover(barTestItem).then(() => {
        discoverDidResolve = true;
      });
      // Wait for both `fx test --list` (not run in parallel) to complete and propagate up to
      // `queue.discover()`.
      await singleCommandDuration();
      await singleCommandDuration();

      assert.ok(spyShowErrorMessage.calledOnce);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(fooTestItem.children.size, 0);
      assert.strictEqual(barTestItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('batches previous failures onto future discoveries', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: new Error('{}'),
        },
      );
      const CHOICES = [
        undefined, // User clicks the (x) button on the notification.
        'Retry',
        'Dismiss',
      ];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => resolve(CHOICES.shift() as any)));

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');

      let discoverDidResolve = false;
      void queue.discover(fooTestItem).then(() => {
        discoverDidResolve = true;
      });
      // Wait the first discovery to fail.
      await singleCommandDuration();

      void queue.discover(barTestItem).then(() => {
        discoverDidResolve = true;
      });
      // Wait the second and third discoveries to fail.
      await singleCommandDuration();
      await singleCommandDuration();
      await singleCommandDuration();
      await singleCommandDuration();

      assert.strictEqual(stubShowErrorMessage.callCount, 3);
      assert.strictEqual(discoverDidResolve, false);
      assert.strictEqual(fooTestItem.children.size, 0);
      assert.strictEqual(barTestItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('reattempts a discovery and succeeds', async function() {
      const TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'FooTest.testA',
                  'FooTest.testB',
                ]
              }
            }
          },
        },
      );
      const CHOICES = ['Retry'];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => resolve(CHOICES.shift() as any)));

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const testItem = controller.createTestItem(TEST_URL, 'foo');

      await queue.discover(testItem);

      assert.ok(stubShowErrorMessage.calledOnce);
      assert.strictEqual(testItem.children.size, 2);
      assert.ok(testItem.children.get('FooTest.testA'));
      assert.ok(testItem.children.get('FooTest.testB'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('only retries failing discoveries when mixed with successful discoveries', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'BarTest.testA',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'FooTest.testA',
                ]
              }
            }
          },
        },
      );
      const CHOICES = ['Retry'];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => resolve(CHOICES.shift() as any)));

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');

      const fooPromise = queue.discover(fooTestItem);
      await queue.discover(barTestItem);
      await fooPromise;

      assert.ok(stubShowErrorMessage.calledOnce);
      assert.strictEqual(fooTestItem.children.size, 1);
      assert.ok(fooTestItem.children.get('FooTest.testA'));
      assert.strictEqual(barTestItem.children.size, 1);
      assert.ok(barTestItem.children.get('BarTest.testA'));
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('batches failing discoveries onto future discoveries when mixed with successful discoveries', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const BAZ_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/baz_test_component.cm';
      const {actualInvocations, expectedInvocations} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'BarTest.testA',
                ]
              }
            }
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [
                  'FooTest.testA',
                ],
              },
            },
          },
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAZ_TEST_URL],
          output: {
            payload: {
              // eslint-disable-next-line @typescript-eslint/naming-convention
              enumerate_test_cases: {
                // eslint-disable-next-line @typescript-eslint/naming-convention
                test_case_names: [],
              },
            },
          },
        },
      );
      const spyShowErrorMessage = sandbox.spy(vscode.window, 'showErrorMessage');

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');
      const bazTestItem = controller.createTestItem(BAZ_TEST_URL, 'baz');

      let isFooResolved = false;

      // Discover `foo` and `bar` in the same batch; `foo` should fail while `bar` passes.
      void queue.discover(fooTestItem).then(() => isFooResolved = true);
      await queue.discover(barTestItem);
      assert.strictEqual(isFooResolved, false);
      assert.strictEqual(spyShowErrorMessage.callCount, 1);
      assert.strictEqual(barTestItem.children.size, 1);
      assert.ok(barTestItem.children.get('BarTest.testA'));

      // Now, trigger a new discovery for `baz`. This will start a new discovery batch that also
      // includes the previously failed `foo` item from the queue, effectively retrying it.
      await queue.discover(bazTestItem);
      assert.strictEqual(isFooResolved, true);
      assert.strictEqual(spyShowErrorMessage.callCount, 1);
      assert.strictEqual(fooTestItem.children.size, 1);
      assert.ok(fooTestItem.children.get('FooTest.testA'));
      assert.strictEqual(bazTestItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });

    it('deduplicates 2 retry buttons rapidly clicked', async function() {
      const FOO_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/foo_test_component.cm';
      const BAR_TEST_URL = 'fuchsia-pkg://a_repo/test_pkg#meta/bar_test_component.cm';
      const {actualInvocations, expectedInvocations, singleCommandDuration} = mockCommands(
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', FOO_TEST_URL],
          output: new Error('{}'),
        },
        {
          args: ['fx', 'test', '--logpath=-', '--list', BAR_TEST_URL],
          output: new Error('{}'),
        },
      );
      const pendingErrorMessageToasts: ((choice: string | undefined) => void)[] = [];
      const stubShowErrorMessage = sandbox.stub(vscode.window, 'showErrorMessage')
        .callsFake(() => new Promise(resolve => pendingErrorMessageToasts.push(resolve as any)));

      const queue = new TestcaseDiscoveryQueue(controller, fx);
      const fooTestItem = controller.createTestItem(FOO_TEST_URL, 'foo');
      const barTestItem = controller.createTestItem(BAR_TEST_URL, 'bar');

      const resolved = {
        foo: false,
        bar: false,
      };

      // Discover `bar` after `foo` sequentially, in another batch.
      void queue.discover(fooTestItem).then(() => resolved.foo = true);
      await singleCommandDuration();
      void queue.discover(barTestItem).then(() => resolved.bar = true);
      await singleCommandDuration();
      await singleCommandDuration();
      assert.strictEqual(stubShowErrorMessage.callCount, 2);

      // Now click the 'Retry' button on both notifications simultaneously.
      pendingErrorMessageToasts.forEach(makeSelection => makeSelection('Retry'));
      await singleCommandDuration();
      await singleCommandDuration();
      await singleCommandDuration(); // Give time to check that we've properly deduped.
      await singleCommandDuration(); // Give time to check that we've properly deduped.
      assert.strictEqual(stubShowErrorMessage.callCount, 3);
      assert.deepStrictEqual(resolved, {foo: false, bar: false});
      assert.strictEqual(fooTestItem.children.size, 0);
      assert.strictEqual(barTestItem.children.size, 0);
      assert.deepStrictEqual(actualInvocations, expectedInvocations);
    });
  });
});
