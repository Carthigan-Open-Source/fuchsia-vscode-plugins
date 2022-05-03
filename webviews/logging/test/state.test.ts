// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import { describe, it } from 'mocha';

import { CURRENT_VERSION, State } from '../src/state';
import * as assert from 'assert';
import { FakeWebviewAPi } from './util';
import { Filter, FilterExpression } from '../src/filter';


describe('LoggingState', function () {
  let vscode : FakeWebviewAPi;

  this.beforeEach(() => {
    vscode = new FakeWebviewAPi();
    vscode.setState({
      filter: 'moniker:foo',
      version: CURRENT_VERSION,
    });
  });

  describe('#constructor', () => {
    it('creates a new empty state when nothing was persisted', () => {
      const state = new State(new FakeWebviewAPi());
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
      assert.deepStrictEqual(state.currentFilterText, '');
    });

    it('creates a new state from the persisted data', () => {
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([
        [
          new Filter({
            category: 'moniker',
            operator: 'contains',
            subCategory: undefined,
            values: ['foo'],
            not: false,
          })
        ]
      ]));
      assert.deepStrictEqual(state.currentFilterText, 'moniker:foo');
    });

    it('creates a new default state when the persisted data is invalid', () => {
      // @ts-ignore: for testing purposes simulate the case when vscode carries invalid data. In
      // this case invalid data is when the selectedFilters object is missing.
      vscode.setState({});
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilterText, '');
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
    });

    it('checks the version when loading the state and loads an empty one if wrong', () => {
      vscode.setState({
        version: CURRENT_VERSION + 100,
        filter: 'core',
      });
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilterText, '');
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
    });
  });

  describe('#registerFilters', () => {
    it('updates the filters when new filters are received and notifies', () => {
      const state = new State(vscode);
      const filter = new FilterExpression([
        [
          new Filter({
            category: 'moniker',
            operator: 'contains',
            subCategory: undefined,
            values: ['bar'],
            not: false,
          }),
        ],
        [
          new Filter({
            category: 'severity',
            operator: 'contains',
            subCategory: undefined,
            values: ['info'],
            not: false
          }),
        ]
      ]);
      let gotFilters = undefined;
      state.addEventListener('filterChange', (event: Event) => {
        // @ts-ignore
        gotFilters = event.detail.filter;
      });
      let filterText = 'moniker:bar severity:info';
      state.registerFilter(filter, filterText);
      assert.deepStrictEqual(gotFilters, filter);
      assert.deepStrictEqual(state.currentFilter, filter);
      assert.deepStrictEqual(state.currentFilterText, filterText);
      assert.deepStrictEqual(vscode.getState(), {
        version: CURRENT_VERSION,
        filter: filterText,
      });
    });
  });

  describe('#reset', () => {
    it('reloads from storage', () => {
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([
        [
          new Filter({
            category: 'moniker',
            operator: 'contains',
            subCategory: undefined,
            values: ['foo'],
            not: false,
          })
        ]
      ]));
      assert.deepStrictEqual(state.currentFilterText, 'moniker:foo');

      vscode.setState({
        filter: 'severity:info',
        version: CURRENT_VERSION,
      });
      state.reset();
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([
        [
          new Filter({
            category: 'severity',
            operator: 'contains',
            subCategory: undefined,
            values: ['info'],
            not: false,
          })
        ]
      ]));
      assert.deepStrictEqual(state.currentFilterText, 'severity:info');
    });
  });
});
