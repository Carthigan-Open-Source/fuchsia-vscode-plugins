// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { WebviewApi } from 'vscode-webview';
import { LogField, LogHeadersData, copyHeaderConst } from './fields';
import { FilterExpression, parseFilter } from './filter';

// Any non-backwards compatible change to PersistedState must increment this value.
export const CURRENT_VERSION = 1;

export type PersistedState = {
  version: number;
  filter: string;
  fields: LogHeadersData,
  wrappingLogs: boolean,
};

/**
 * Wrapper around the state encapsulating common operations.
 *
 * Anything stored through `vscode.setState` will be persisted across editor restarts.
 */
export class State extends EventTarget {
  private filter: FilterExpression = new FilterExpression([]);
  private filterText: string = '';
  private fields = copyHeaderConst();
  private wrappingLogs: boolean = true;

  /**
   * Create a new state object. This will load the previously set filters from storage.
   */
  constructor(private vscode: WebviewApi<PersistedState>) {
    super();
    this.reset();
  }

  /**
   * Whether or not the wrap logs option is set.
   */
  public get shouldWrapLogs(): boolean {
    return this.wrappingLogs;
  }

  /**
   * Updates the set wrap logs option.
   */
  public set shouldWrapLogs(shouldWrap: boolean) {
    this.wrappingLogs = shouldWrap;
    this.vscode.setState({
      version: CURRENT_VERSION,
      filter: this.filterText,
      fields: this.fields,
      wrappingLogs: this.wrappingLogs,
    });
  }

  /**
   * Keep track of width of the resized columns.
   * @param field field of targeted column
   * @param width attribute to be stored in state
   */
  public setHeaderWidth(header: LogField, width: string) {
    this.fields[header].width = width;
    this.vscode.setState({
      version: CURRENT_VERSION,
      filter: this.filterText,
      fields: this.fields,
      wrappingLogs: this.wrappingLogs,
    });
  }

  /**
   * Updates the list of active filters with the given new set of filters.
   * @param filters new filters to add to the current set of filters.
   */
  public registerFilter(expression: FilterExpression, filterText: string) {
    this.filter = expression;
    this.filterText = filterText;
    this.vscode.setState({
      version: CURRENT_VERSION,
      filter: filterText,
      fields: this.fields,
      wrappingLogs: this.wrappingLogs,
    });
    this.dispatchEvent(new CustomEvent('filterChange', {
      detail: {
        filter: this.filter,
      }
    }));
  }

  get currentFields(): LogHeadersData {
    return this.fields;
  }

  get currentFilter(): FilterExpression {
    return this.filter;
  }

  get currentFilterText(): string {
    return this.filterText;
  }

  /**
   * Loads the persisted state into the current state.
   */
  public reset() {
    const currentState = this._currentPersistentState();
    if (currentState.filter === undefined
      || currentState.filter === null
      || currentState.filter === '') {
      this.filter = new FilterExpression([]);
      this.filterText = '';
    } else {
      const parseResult = parseFilter(currentState.filter);
      if (parseResult.ok) {
        this.filter = parseResult.value;
      } else {
        this.filter = new FilterExpression([]);
      }
      this.filterText = currentState.filter;
    }
    if (currentState.fields === undefined) {
      this.fields = copyHeaderConst();
    } else {
      this.fields = currentState.fields;
    }
  }

  _currentPersistentState(): PersistedState {
    const state = this.vscode.getState();
    if (state === undefined || state?.version !== CURRENT_VERSION) {
      return {
        version: CURRENT_VERSION,
        filter: '',
        fields: copyHeaderConst(),
        wrappingLogs: true,
      };
    }
    return {
      version: state.version,
      filter: state.filter,
      fields: state.fields ?? copyHeaderConst(),
      wrappingLogs: state.wrappingLogs ?? true,
    };
  }
}
