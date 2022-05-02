// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { WebviewApi } from 'vscode-webview';
import { Filter, parseFilters } from './filter';

// Any non-backwards compatible change to PersistedState must increment this value.
export const CURRENT_VERSION = 1;

export type PersistedState = {
  version: number;
  filter: string;
};

/**
 * Wrapper around the state encapsulating common operations.
 *
 * Anything stored through `vscode.setState` will be persisted across editor restarts.
 */
export class State extends EventTarget {
  private filters: Filter[] = [];
  private filterText: string = '';

  /**
   * Create a new state object. This will load the previously set filters from storage.
   */
  constructor(private vscode: WebviewApi<PersistedState>) {
    super();
    this.reset();
  }

  /**
   * Updates the list of active filters with the given new set of filters.
   * @param filters new filters to add to the current set of filters.
   */
  public registerFilters(filters: Filter[], filterText: string) {
    this.filters = filters;
    this.filterText = filterText;
    this.vscode.setState({
      version: CURRENT_VERSION,
      filter: filterText,
    });
    this.dispatchEvent(new CustomEvent('filterChange', {
      detail: {
        filters: this.filters,
      }
    }));
  }

  get currentFilters(): Filter[] {
    return this.filters;
  }

  get currentFilterText(): string {
    return this.filterText;
  }

  /**
   * Loads the persisted state into the current state.
   */
  public reset() {
    const currentState = this._currentPersistentState();
    this.filters = parseFilters(currentState.filter ?? '');
    this.filterText = currentState.filter ?? '';
  }

  _currentPersistentState(): PersistedState {
    const state = this.vscode.getState();
    if (state === undefined || state?.version !== CURRENT_VERSION) {
      return {
        version: CURRENT_VERSION,
        filter: '',
      };
    }
    return {
      version: state.version,
      filter: state.filter,
    };
  }
}
