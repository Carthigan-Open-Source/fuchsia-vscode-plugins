// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { describe, it } from 'mocha';
import { State } from '../state';
import * as assert from 'assert';
import { SELECT_ALL_ID, SELECT_ALL_TEXT } from '../constants';
import { FakeWebviewAPi } from './util';

describe('LoggingState', function () {
  let vscode : FakeWebviewAPi;

  this.beforeEach(() => {
    vscode = new FakeWebviewAPi();
    vscode.setState({
      selectedFilters: {
        moniker: 'foo',
      }
    });
  });

  describe('#constructor', () => {
    it('creates a new empty state when nothing was persisted', () => {
      const state = new State(new FakeWebviewAPi());
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: SELECT_ALL_ID,
          values: []
        }
      });
    });

    it('creates a new state from the persisted data', () => {
      const state = new State(vscode);
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: '0',
          values: ['foo']
        }
      });
    });

    it('creates a new default state when the persisted data is invalid', () => {
      // @ts-ignore: for testing purposes simulate the case when vscode carries invalid data. In
      // this case invalid data is when the selectedFilters object is missing.
      vscode.setState({});
      const state = new State(vscode);
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: SELECT_ALL_ID,
          values: []
        }
      });
    });
  });

  describe('#trackLogMoniker', () => {
    it('when the moniker exists, it ignores it', async () => {
      const state = new State(vscode);
      const result = state.trackLogMoniker('foo');
      assert.deepStrictEqual(result, {monikerId: '0', isNew: false});
    });

    it('when the moniker is new, it rememebrs it', async () => {
      vscode.setState({
        selectedFilters: {
          moniker: 'foo',
        }
      });
      const state = new State(vscode);
      let result = state.trackLogMoniker('bar');
      assert.deepStrictEqual(result, {monikerId: '1', isNew: true});

      result = state.trackLogMoniker('bar');
      assert.deepStrictEqual(result, {monikerId: '1', isNew: false});

      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: '0',
          values: ['foo', 'bar']
        }
      });
    });
  });

  describe('#setSelectedMonikerId', async () => {
    it('stores the selected moniker name in the state', async () => {
      const state = new State(vscode);
      const { monikerId, isNew: _ } = state.trackLogMoniker('bar');
      state.setSelectedMonikerId(monikerId);
      assert.deepStrictEqual(vscode.getState(), {
        selectedFilters: {
          moniker: 'bar'
        }
      });
    });

    it('ignores an unknown id', async () => {
      const state = new State(vscode);
      state.setSelectedMonikerId('123');
      assert.deepStrictEqual(vscode.getState(), {
        selectedFilters: {
          // Foo was set when initializing on beforeEach.
          moniker: 'foo'
        }
      });
    });

    it('accepts select all', async () => {
      const state = new State(vscode);
      state.setSelectedMonikerId(SELECT_ALL_ID);
      assert.deepStrictEqual(vscode.getState(), {
        selectedFilters: {
          // Foo was set when initializing on beforeEach.
          moniker: null,
        }
      });
    });
  });

  describe('#shouldShow', () => {
    it('returns true when the filter selected id matches the argument', async () => {
      const state = new State(vscode);
      const  { monikerId, isNew: _ } = state.trackLogMoniker('foo');
      state.setSelectedMonikerId(monikerId);
      assert.strictEqual(state.shouldShow('moniker', monikerId), true);
    });

    it('always true when the filter selected id is for all', async () => {
      const state = new State(vscode);
      state.setSelectedMonikerId(SELECT_ALL_ID);
      assert.strictEqual(state.shouldShow('moniker', '100'), true);
      assert.strictEqual(state.shouldShow('moniker', '123'), true);
    });
  });

  describe('#getSelectedInfo', () => {
    it('returns the filter selected id and moniker', async () => {
      const state = new State(vscode);
      const result = state.getSelectedInfo('moniker');
      assert.deepStrictEqual(result, {id: '0', value: 'foo'});
    });

    it('returns the select all id and text when no filter is selected', async () => {
      const state = new State(new FakeWebviewAPi());
      const result = state.getSelectedInfo('moniker');
      assert.deepStrictEqual(result, {id: SELECT_ALL_ID, value: SELECT_ALL_TEXT});
    });
  });

  describe('#reset', () => {
    it('resets the current monikers being tracked but leaves the storage', () => {
      const state = new State(vscode);
      state.trackLogMoniker('bar');
      state.setSelectedMonikerId('1');
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: '1',
          values: ['foo', 'bar']
        }
      });

      state.reset();
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: '0',
          values: ['bar']
        }
      });
    });
  });
});
