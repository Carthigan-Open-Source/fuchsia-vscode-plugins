// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { describe, it } from 'mocha';
import { WebviewApi } from 'vscode-webview';
import { State, PersistedState } from '../state';
import * as assert from 'assert';
import { SELECT_ALL_ID, SELECT_ALL_TEXT } from '../constants';
import { LogData } from '../log_data';

class FakeWebviewAPi implements WebviewApi<PersistedState> {
  private state: PersistedState | undefined;

  postMessage(message: unknown): void {
    throw new Error('Method not implemented.');
  }

  setState<T extends PersistedState | undefined>(newState: T): T {
    this.state = newState;
    return newState;
  }

  getState(): PersistedState | undefined {
    return this.state;
  }
}

function sampleLogData(moniker: string): LogData {
  return {
    moniker,
    metadata: {
      errors: [],
      // eslint-disable-next-line @typescript-eslint/naming-convention
      component_url: '',
      timestamp: 123,
      severity: 'Info',
      tags: [],
      pid: undefined,
      tid: undefined,
      file: undefined,
      line: undefined,
    },
    payload: {
      root: {
        message: {
          value: 'msg'
        },
        keys: undefined,
        printf: undefined
      },
    },
  };
}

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
    it('crates a new empty state when nothing was persisted', () => {
      const state = new State(new FakeWebviewAPi());
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: SELECT_ALL_ID,
          values: []
        }
      });
    });

    it('crates a new state from the persisted data', () => {
      const state = new State(vscode);
      assert.deepStrictEqual(state.current, {
        moniker: {
          selectedId: '0',
          values: ['foo']
        }
      });
    });
  });

  describe('#trackLogMoniker', () => {
    it('when the moniker exists, it ignores it', async () => {
      const state = new State(vscode);
      const result = state.trackLogMoniker(sampleLogData('foo'));
      assert.deepStrictEqual(result, {monikerId: '0', isNew: false});
    });

    it('when the moniker is new, it rememebrs it', async () => {
      vscode.setState({
        selectedFilters: {
          moniker: 'foo',
        }
      });
      const state = new State(vscode);
      let result = state.trackLogMoniker(sampleLogData('bar'));
      assert.deepStrictEqual(result, {monikerId: '1', isNew: true});

      result = state.trackLogMoniker(sampleLogData('bar'));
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
      const { monikerId, isNew: _ } = state.trackLogMoniker(sampleLogData('bar'));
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
      const  { monikerId, isNew: _ } = state.trackLogMoniker(sampleLogData('foo'));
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
});
