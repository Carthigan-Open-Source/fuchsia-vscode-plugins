// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { SELECT_ALL_ID, SELECT_ALL_TEXT } from './constants';
import { WebviewApi } from 'vscode-webview';

export interface PersistedState {
  selectedFilters: { moniker: string | null };
}

// TODO(fxbug.dev/93310): add new categories here (type Category = "moniker" | "..." | ...;
export type Category = 'moniker';

interface Filter {
  selectedId: string;
  values: string[];
}

/**
 * Wrapper around the state encapsulating common operations.
 *
 * Anything stored through `vscode.setState` will be persisted across editor restarts.
 * At the moment, we only persist the moniker that a user selected for filtering.
 */
export class State {
  private filters: Record<Category, Filter> = {
    moniker: { values: [], selectedId: SELECT_ALL_ID }
  };

  /**
   * Create a new state object. This will load the previously set filters from storage.
   */
  constructor(private vscode: WebviewApi<PersistedState>) {
    this.reset();
  }

  get current(): Record<Category, Filter> {
    return this.filters;
  }

  public reset() {
    const currentState = this._currentPersistentState();
    if (currentState.selectedFilters.moniker !== null) {
      this.filters = {
        moniker: {
          values: [currentState.selectedFilters.moniker],
          selectedId: '0'
        },
      };
    } else {
      this.filters = {
        moniker: {
          values: [],
          selectedId: SELECT_ALL_ID,
        }
      };
    }
  }

  /**
   * Keeps track of the moniker identifying the component which emitted the given log to make it
   * available for filtering.
   */
  trackLogMoniker(moniker: string) {
    const monikerId = this.filters.moniker.values.findIndex((element) => element === moniker);
    if (monikerId === -1) {
      this.filters.moniker.values.push(moniker);
      return {
        monikerId: `${this.filters.moniker.values.length - 1}`,
        isNew: true,
      };
    }
    return {
      monikerId: `${monikerId}`,
      isNew: false,
    };
  }

  /**
   * Checks whether an id in a category of filters is selected.
   */
  shouldShow(filterCategory: Category, id: string): boolean {
    const filter = this.filters[filterCategory];
    return filter?.selectedId === SELECT_ALL_ID || filter?.selectedId === id;
  }

  /**
   * Stores the selected moniker in the persistent state.
   */
  setSelectedMonikerId(id: string) {
    const selectedIndex = parseInt(id);
    if (id === SELECT_ALL_ID) {
      this.filters.moniker.selectedId = SELECT_ALL_ID;
      this._recordSelectedMoniker(null);
    } else if (selectedIndex < this.filters.moniker.values.length) {
      const moniker = this.filters.moniker.values[selectedIndex];
      this.filters.moniker.selectedId = id;
      this._recordSelectedMoniker(moniker);
    }
  }

  /**
   * Gets the filter category data.
   */
  getSelectedInfo(category: Category): { id: string, value: string } {
    if (this.filters[category].selectedId === SELECT_ALL_ID) {
      return { id: SELECT_ALL_ID, value: SELECT_ALL_TEXT };
    }
    const selectedIndex = parseInt(this.filters[category].selectedId);
    return {
      id: this.filters[category].selectedId,
      value: this.filters[category].values[selectedIndex],
    };
  }

  /**
   * Updates persistent storage with the given moniker as selected.
   */
  _recordSelectedMoniker(moniker: string | null) {
    let state = this._currentPersistentState();
    state.selectedFilters.moniker = moniker;
    this.vscode.setState(state);
  }

  _currentPersistentState(): PersistedState {
    const state = this.vscode.getState();
    if (state === null || state === undefined
      || state.selectedFilters === undefined || state.selectedFilters === null) {
      return {
        selectedFilters: { moniker: null },
      };
    }
    return state;
  }
}
