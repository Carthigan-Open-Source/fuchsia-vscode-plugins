// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import assert from 'assert'; // not esm
import * as vscode from 'vscode';
import { describe, it } from 'mocha';
import { createSandbox, type SinonSpy } from 'sinon';
import { Logger } from '../../logger';
import { toList, PkgHistory, type Packages } from '../../workflow/set';
import { BUILD_MATCHER, logOutput } from '../../workflow/build';

describe('WorkflowTest', function () {

  const sandbox = createSandbox();
  let logger: Logger;
  let info: SinonSpy<[message: string, category?: string | undefined, ...args: unknown[]], void>;
  let error: SinonSpy<[message: string, category?: string | undefined, ...args: unknown[]], void>;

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
    const mockMemento = {
      get: sandbox.stub(),
      update: sandbox.stub()
    } as unknown as vscode.Memento;
    const pkgHistory = new PkgHistory(mockMemento);
    const prevBuild = {
      buildInfo: {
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
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          base_package_labels: {
            notes: '--with-base argument of `fx set`',
            title: 'Base packages',
            value: ['//other:tests']
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          cache_package_labels: {
            notes: '--with-cache argument of `fx set`',
            title: 'Cache packages',
            value: ['//src/other:tests']
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          developer_test_labels: {
            notes: '--with-test argument of `fx set`',
            title: 'Developer tests',
            value: ['//other:tests']
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          universe_package_labels: {
            notes: '--with argument of `fx set`',
            title: 'Universe packages',
            value: ['//examples', '//examples:tests']
          }
        }
      }
    };
    const products = ['Product1', 'Product2'];
    const boards = ['BoardA', 'BoardB', 'BoardC'];
    const compilations = ['debug', 'release', 'balanced'];

    it('Test data conversion from fx output to list', () => {
      let board, product, compilation;
      const packages: Packages[] = [];
      const items = prevBuild.buildInfo.items;
      for (const item in items) {
        switch (item) {
          case 'boards':
            board = items[item].value;
            break;
          case 'products':
            product = items[item].value;
            break;
          case 'compilation_mode':
            compilation = items[item].value;
            break;
          default:
            packages.push((items as unknown as Record<string, Packages>)[item]);
        }
      }

      const productList = toList(products, product);
      const boardList = toList(boards, board);
      const compilationList = toList(compilations, compilation);
      const selection = pkgHistory.update(packages);
      const packageList = pkgHistory.toList(selection);

      assert.equal(productList[0].label, product);
      assert.equal(boardList[0].label, board);
      assert.equal(compilationList[0].label, compilation);
      assert.equal(productList.length, 2);
      assert.equal(boardList.length, 3);
      assert.equal(compilationList.length, 3);
      assert.equal(packageList.length, 9); // 5 packages & 4 separators
    });

    it('Has one package selected in list', () => {
      const selection = pkgHistory.update([{
        'title': 'Universe packages',
        'value': [
          '//examples'
        ],
        'notes': '--with argument of `fx set`'
      }] as Array<Packages>);
      const packageList = pkgHistory.toList(selection);
      assert.equal(selection.get('Universe packages')?.size, 1);
      assert.equal(packageList.length, 9); // 5 package & 4 separators
    });

    it('Has no packages selected in list', () => {
      const selection = pkgHistory.update([] as Array<Packages>);
      const packageList = pkgHistory.toList(selection);
      packageList.forEach((pkg) => {
        if (pkg.kind !== vscode.QuickPickItemKind.Separator) {
          assert.equal(pkg.picked, false);
        }
      });
      assert.equal(packageList.length, 9); // 5 packages & 4 separators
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
        const match = msg.match(BUILD_MATCHER);
        if (match) {
          count++;
          const expected = expectedOutput.shift();
          assert.strictEqual(expected, match[0]);
        }
      });
      assert.strictEqual(count, 3);
    });

    it('Logs build messages to the output', () => {
      testOutput.forEach((msg) => {
        logOutput({
          message: msg,
          category: 'fx build',
          inMatcher: !!msg.match(BUILD_MATCHER),
          logChannel: logger
        });
      });
      sandbox.assert.callCount(info, 5);
      sandbox.assert.callCount(error, 2);
    });
  });

});
