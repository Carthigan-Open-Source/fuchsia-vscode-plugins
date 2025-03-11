// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, SinonSpy } from 'sinon';
import { Logger } from '../../logger';
import { toList, BUILD_MATCHER, logOutput } from '../../workflow';

describe('WorkflowTest', function () {

  const sandbox = createSandbox();
  let logger: Logger;
  let info: SinonSpy<[message: string, category?: string | undefined, ...args: any[]], void>;
  let error: SinonSpy<[message: string, category?: string | undefined, ...args: any[]], void>;

  this.beforeEach(function () {
    const log = sandbox.spy(vscode.window.createOutputChannel)('test_fx', { log: true });
    logger = new Logger(log);
    info = sandbox.spy(logger, 'info');
    error = sandbox.spy(logger, 'error');
  });

  this.afterEach(function () {
    sandbox.restore();
  });

  describe('for fx set', function () {
    const prevBuild = {
      'buildInfo': {
        name: 'Build Info',
        items: {
          boards: {
            notes: '//boards/Product1.gni',
            title: 'Board',
            value: 'BoardB'
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          compilation_mode: {
            notes: null,
            title: 'Compilation mode',
            value: 'debug'
          },
          products: {
            notes: '//products/BoardB.gni',
            title: 'Product',
            value: 'Product1'
          }
        }
      }
    };
    const products = 'Product1\nProduct2';
    const boards = 'BoardA\nBoardB\nBoardC';
    const compilations = ['debug', 'release', 'balanced'];

    it('Test data conversion from fx output to list', () => {
      let product = prevBuild.buildInfo.items.products.value;
      let board = prevBuild.buildInfo.items.boards.value;
      let compilation = prevBuild.buildInfo.items.compilation_mode.value;

      const productList = toList(products, product);
      const boardList = toList(boards, board);
      const compilationList = toList(compilations, compilation);

      assert.equal(productList[0].label, product);
      assert.equal(boardList[0].label, board);
      assert.equal(compilationList[0].label, compilation);
      assert.equal(productList.length, 2);
      assert.equal(boardList.length, 3);
      assert.equal(compilationList.length, 3);
    });
  });

  describe('for fx build', function () {
    const testOutput = [
      'ninja: Entering directory `./fuchsia/out/default',
      '[1/45][  4%/00:01](959) RUST .../errors.rmeta',
      '[4/45][  8%/00:04](0) this msg should be clipped',
      '[2,435 / 4,262] this item should be hidden from notifications (510 actions, 0 running)',
      '[45/45][  100%/00:10](0) this msg should be clipped',
      'ERROR at //examples/hello_world/BUILD.gn:21:3: Expecting assignment or function call.',
      'ninja: error: rebuilding \'build.ninja\': subcommand failed',
    ];

    const expectedOutput = [
      '[1/45][  4%/00:01](959)',
      '[4/45][  8%/00:04](0)',
      '[45/45][  100%/00:10](0)'
    ];

    it('Test build matcher for notification msg', () => {
      let count = 0;
      testOutput.forEach((msg) => {
        let match = msg.match(BUILD_MATCHER);
        if (match) {
          count++;
          let expected = expectedOutput.shift();
          assert.strictEqual(expected, match[0]);
        }
      });
      assert.strictEqual(count, 3);
    });

    it('Logs build messages to the output', () => {
      testOutput.forEach((msg) => {
        logOutput(msg, !!msg.match(BUILD_MATCHER), logger);
      });
      sandbox.assert.callCount(info, 5);
      sandbox.assert.callCount(error, 2);
    });
  });

});
