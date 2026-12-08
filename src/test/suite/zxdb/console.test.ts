// Copyright 2026 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, createStubInstance, type SinonStub } from 'sinon';

import * as logger from '../../../logger';
import { createFakeChildProcess } from '../utils';

import { Fx } from '../../../fx';
import { ZxdbConsole } from '../../../zxdb/console';

import { type ChildProcessWithoutNullStreams } from 'child_process';
import * as Net from 'net';
import { EventEmitter } from 'events';

/**
 * Assert that the actual value has the specified substring.
 * @param actual
 * @param subString
 */
function assertIncludes(actual: string, subString: string) {
  assert.strictEqual(
    actual.includes(subString),
    true,
    `"${actual}" does not contain "${subString}\n"`,
  );
}

// Create a promise by calling event() and resolve it by calling trigger().
class EventTrigger {
  private waitResolve?: () => void;
  public event() {
    return new Promise<void>((resolve) => {
      this.waitResolve = resolve;
    });
  };

  public trigger() {
    if (!this.waitResolve) {
      return;
    }
    this.waitResolve();
    this.waitResolve = undefined;
  }
}

describe('Console', function () {
  const sandbox = createSandbox();
  // Aleatory port number at the beginning of each test. Invoking 'ffx debug' will increase the
  // current port number by 1.
  const START_PORT = 14567;
  let console: ZxdbConsole;
  let zxdbProcess: ChildProcessWithoutNullStreams;
  let ffxCallArgs: string[][];
  let socketEvents: EventEmitter;
  let socketConnectCallCount: number;
  let socketDestroyCallCount: number;
  let socketCreate: EventTrigger;
  // keep track of each 'ffx debug' invocation run state.
  let zxdbProcessesRunning: boolean[];
  let zxdbPortNumber: number | undefined;
  let zxdbException: string;

  this.beforeEach(function () {
    const log = vscode.window.createOutputChannel('zxdb_console.test', { log: true });
    logger.initLogger(log);

    socketCreate = new EventTrigger();
  });

  this.afterEach(function () {
    sandbox.restore();
  });

  /**
   * lauchZxdb wrapper.
   * @param onZxdbProcess callback to start executing after the zxdb process has started.
   * @returns Promise console.lauchZxdb() that resolves the a port number when connection is successful.
   */
  function lauchZxdb(onZxdbProcess: () => Promise<void>) {
    socketConnectCallCount = 0;
    const socket = createStubInstance(Net.Socket);
    (socket.connect as unknown as
      SinonStub<[p: number, h: string], sinon.SinonStubbedInstance<Net.Socket>>)
      .callsFake(() => {
        socketConnectCallCount++;
        socketCreate.trigger();
        return socket;
      });

    socketEvents = new EventEmitter();
    socketDestroyCallCount = 0;
    socket.destroy.callsFake(() => {
      socketDestroyCallCount++;
      socketEvents.removeAllListeners();
      return socket;
    });

    socket.on.callsFake((event: string, listener: (err?: Error) => void) => {
      socketEvents.on(event, listener);
      return socket;
    });

    // bypass "TypeError: Descriptor for property Socket is non-configurable and non-writable"
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mutableNet = require('net') as typeof Net;
    sandbox.stub(mutableNet, 'Socket').returns(socket);

    ffxCallArgs = [];
    zxdbProcessesRunning = [];
    const fxTool = createStubInstance(Fx);
    fxTool.runStreaming.callsFake((args: string[]) => {
      ffxCallArgs.push([...args]);
      void onZxdbProcess();
      zxdbProcess = createFakeChildProcess() as ChildProcessWithoutNullStreams;
      const idx = zxdbProcessesRunning.push(true) - 1;
      zxdbProcess.on('close', () => {
        zxdbProcessesRunning[idx] = false;
      });
      return zxdbProcess;
    });

    console = new ZxdbConsole(fxTool);
    console.retryWaitTimeMs = 1;

    let portNumber = START_PORT;

    const server: sinon.SinonStubbedInstance<Net.Server> = createStubInstance(Net.Server);
    server.address.callsFake(() => {
      return {
        address: '',
        family: '',
        port: portNumber++,
      };
    });
    server.listen.callsFake((listeningListener: () => void) => {
      listeningListener();
      return server;
    });
    server.close.callsFake((callback?: ((err?: Error) => void)) => {
      if (callback) {
        callback();
      }
      return server;
    });
    sandbox.stub(mutableNet, 'createServer').returns(server);

    const session = {} as vscode.DebugSession;
    zxdbPortNumber = undefined;
    zxdbException = '';
    return console.lauchZxdb(session, /* timeout ms */ 50).then((portNumber) => {
      zxdbPortNumber = portNumber;
    }).catch((err) => {
      assert.strictEqual(err instanceof Error, true);
      zxdbException = (err as Error).message.toLowerCase();
    });
  }

  describe('when launching zxdb', function () {
    // Simulate a crashing debugger from an undetermined cause.
    // Outcome: attempt to connect twice, and return exception.
    it('should invoke zxdb twice and throw an exception when zxdb crashes from unknow reasons', async () => {
      // Called after creating zxdb process
      const onZxdbProcess = async () => {
        await socketCreate.event();
        zxdbProcess.kill();
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, undefined);
      assertIncludes(zxdbException, 'zxdb process terminated');
      assert.deepStrictEqual(ffxCallArgs.length, 2);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(ffxCallArgs[1], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', (START_PORT + 1).toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 2);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [false, false]);
    });

    // Simulate a crashing debugger because it cannot connect to socket.
    // Outcome: attempt to connect twice, and return exception.
    it('should invoke zxdb twice and throw a connection exception when zxdb fails to connect', async () => {
      // Called after creating zxdb process
      const onZxdbProcess = async () => {
        await socketCreate.event();
        zxdbProcess.stderr?.emit('data', 'Failed to initialize debug adapter: Could not bind socket to port: 15678');
        zxdbProcess.kill();
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, undefined);
      assertIncludes(zxdbException, 'could not connect to port');
      assert.deepStrictEqual(ffxCallArgs.length, 2);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(ffxCallArgs[1], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', (START_PORT + 1).toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 2);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [false, false]);
    });

    // Simulate connecting on the first try, no socket errors.
    // Outcome: return START_PORT as the port number.
    it('Should return the port number for a successful connection to zxdb', async () => {
      const onZxdbProcess = async () => {
        await socketCreate.event();
        socketEvents.emit('connect');
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, START_PORT);
      assert.deepStrictEqual(zxdbException, '');
      assert.deepStrictEqual(ffxCallArgs.length, 1);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 1);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [true]);
      console.destroyZxdbProcess();
      assert.deepStrictEqual(zxdbProcessesRunning, [false]);
    });

    // Simulate connecting on the first try, two socket errors.
    // Outcome: return START_PORT as the port number.
    it('Should return the port number for a successful connection to zxdb despite of previous socket errors', async () => {
      const onZxdbProcess = async () => {
        await socketCreate.event();
        socketEvents.emit('error', new Error('error 1'));
        await socketCreate.event();
        socketEvents.emit('error', new Error('error 2'));
        await socketCreate.event();
        socketEvents.emit('connect');
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, START_PORT);
      assert.deepStrictEqual(zxdbException, '');
      assert.deepStrictEqual(ffxCallArgs.length, 1);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 3);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [true]);
      console.destroyZxdbProcess();
      assert.deepStrictEqual(zxdbProcessesRunning, [false]);
    });

    // Simulate a crashing debugger once and then connect after two socket errors.
    // Outcome: attempt to connect twice, and return second socket port number.
    it('Should return the port number for a successful connection to zxdb after a crash', async () => {
      let runIdx = 0;
      const onZxdbProcess = async () => {
        await socketCreate.event();
        if (runIdx++ === 0) {
          zxdbProcess.kill();
        } else {
          socketEvents.emit('error', new Error('error 1'));
          await socketCreate.event();
          socketEvents.emit('error', new Error('error 2'));
          await socketCreate.event();
          socketEvents.emit('connect');
        }
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, START_PORT + 1);
      assert.deepStrictEqual(zxdbException, '');
      assert.deepStrictEqual(ffxCallArgs.length, 2);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(ffxCallArgs[1], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', (START_PORT + 1).toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 4);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [false, true]);
      console.destroyZxdbProcess();
      assert.deepStrictEqual(zxdbProcessesRunning, [false, false]);
    });

    // Simulate two socket errors and then timeout.
    // Outcome: timeout exception.
    it('Should throw timeout exception for unresponsive zxdb', async () => {
      const onZxdbProcess = async () => {
        await socketCreate.event();
        socketEvents.emit('error', new Error('error 1'));
        await socketCreate.event();
        socketEvents.emit('error', new Error('error 2'));
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, undefined);
      assertIncludes(zxdbException, 'timeout');
      assert.deepStrictEqual(ffxCallArgs.length, 1);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 3);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [false]);
    });

    // Simulate socket error, program crash, 2 socket errors and then timeout
    // Outcome: attempt to connect twice, and then timeout exception.
    it('Should throw timeout exception for unresponsive zxdb after a crash', async () => {
      let runIdx = 0;
      const onZxdbProcess = async () => {
        await socketCreate.event();
        if (runIdx++ === 0) {
          socketEvents.emit('error', new Error('error 1'));
          await socketCreate.event();
          zxdbProcess.kill();
        } else {
          socketEvents.emit('error', new Error('error 1'));
          await socketCreate.event();
          socketEvents.emit('error', new Error('error 2'));
        }
      };

      await lauchZxdb(onZxdbProcess);
      assert.deepStrictEqual(zxdbPortNumber, undefined);
      assertIncludes(zxdbException, 'timeout');
      assert.deepStrictEqual(ffxCallArgs.length, 2);
      assert.deepStrictEqual(ffxCallArgs[0], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', START_PORT.toString()]);
      assert.deepStrictEqual(ffxCallArgs[1], ['debug', '--new-agent', '--', '--enable-debug-adapter', '--debug-adapter-port', (START_PORT + 1).toString()]);
      assert.deepStrictEqual(socketConnectCallCount, 5);
      assert.deepStrictEqual(socketDestroyCallCount, socketConnectCallCount);
      assert.deepStrictEqual(zxdbProcessesRunning, [false, false]);
    });
  });
});
