// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { SEARCH_PLACEHOLDER } from '../src/constants';
import { FilterExpression, parseFilter } from '../src/filter';
import { State } from '../src/state';

export const PARSING_ERROR_MSG_ID = 'search-parse-error-msg';

export class LogControl {
  private root: HTMLDivElement;
  private search: HTMLInputElement;
  private error: HTMLParagraphElement;

  constructor(private state: State) {
    this.root = document.createElement('div');
    this.root.id = 'log-control';

    // Create the search box.
    this.search = document.createElement('input');
    this.search.id = 'search';
    this.search.type = 'text';
    this.search.placeholder = SEARCH_PLACEHOLDER;

    // Create the space for the error message
    this.error = document.createElement('p') as HTMLParagraphElement;
    this.error.id = PARSING_ERROR_MSG_ID;
    this.error.innerText = '';
    this.error.hidden = true;

    if (this.state.currentFilterText.length > 0) {
      this.search.value = this.state.currentFilterText;
      const parseResult = parseFilter(this.state.currentFilterText);
      if (!parseResult.ok) {
        this.setError(parseResult.error);
      }
    }

    this.search.addEventListener('keypress', (e) => {
      const event = e as KeyboardEvent;
      this.error.hidden = true;
      if (event.key === 'Enter') {
        const searchText = this.search.value.trim();
        if (searchText.length === 0) {
          this.state.registerFilter(new FilterExpression([]), '');
        } else {
          const searchText = this.search.value.trim();
          const result = parseFilter(searchText);
          if (result.ok) {
            this.state.registerFilter(result.value, searchText);
          } else {
            this.setError(result.error);
          }
        }
      }
    });

    // Hide the error on keydown events such as backspace.
    this.search.addEventListener('keydown', (e) => {
      this.error.hidden = true;
    });

    this.root.appendChild(this.search);
    this.root.appendChild(this.error);
  }

  public reset() {
    this.search.value = '';
  }

  get element(): HTMLDivElement {
    return this.root;
  }

  private setError(error: string) {
    this.error.innerText = error;
    this.error.hidden = false;
  }
}
