// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { describe, it } from 'mocha';
import * as constant from '../src/constants';
import { CURRENT_VERSION, State } from '../src/state';
import * as assert from 'assert';
import { FakeWebviewAPi } from './util';
import { copyHeaderConst } from '../src/fields';
import { Filter, FilterExpression } from '../src/filter';

describe('LoggingState', function () {
  let vscode: FakeWebviewAPi;
  let testFields = copyHeaderConst();

  this.beforeEach(() => {
    vscode = new FakeWebviewAPi();
    testFields.timestamp.displayName = 'Uptime';
    vscode.setState({
      filter: 'moniker:foo',
      version: CURRENT_VERSION,
      fields: testFields,
      wrappingLogs: true,
    });
  });

  describe('#constructor', () => {
    it('creates a new empty state when nothing was persisted', () => {
      const state = new State(new FakeWebviewAPi());
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
      assert.deepStrictEqual(state.currentFilterText, '');
      assert.deepStrictEqual(state.currentFields, constant.LOGS_HEADERS);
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
      assert.deepStrictEqual(state.currentFields, testFields);
    });

    it('creates a new default state when the persisted data is invalid', () => {
      // @ts-ignore: for testing purposes simulate the case when vscode carries invalid data. In
      // this case invalid data is when the selectedFilters object is missing.
      vscode.setState({});
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilterText, '');
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
      assert.deepStrictEqual(state.currentFields, constant.LOGS_HEADERS);
      assert.deepStrictEqual(state.shouldWrapLogs, true);
    });

    it('checks the version when loading the state and loads an empty one if wrong', () => {
      vscode.setState({
        version: CURRENT_VERSION + 100,
        filter: 'core',
        fields: testFields,
        wrappingLogs: true,
      });
      const state = new State(vscode);
      assert.deepStrictEqual(state.currentFilterText, '');
      assert.deepStrictEqual(state.currentFilter, new FilterExpression([]));
      assert.deepStrictEqual(state.currentFields, constant.LOGS_HEADERS);
      assert.deepStrictEqual(state.shouldWrapLogs, true);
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
      let gotFilters;
      state.addEventListener('filterChange', (event) => {
        gotFilters = (event as CustomEvent).detail.filter;
      });
      let filterText = 'moniker:bar severity:info';
      state.registerFilter(filter, filterText);
      assert.deepStrictEqual(gotFilters, filter);
      assert.deepStrictEqual(state.currentFilter, filter);
      assert.deepStrictEqual(state.currentFilterText, filterText);
      assert.deepStrictEqual(vscode.getState(), {
        version: CURRENT_VERSION,
        filter: filterText,
        fields: testFields,
        wrappingLogs: true,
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

      let testFields = constant.LOGS_HEADERS;
      testFields.message.displayName = 'MSG';
      vscode.setState({
        filter: 'severity:info',
        version: CURRENT_VERSION,
        fields: testFields,
        wrappingLogs: true,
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
