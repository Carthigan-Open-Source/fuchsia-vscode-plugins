// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import  { SEARCH_PLACEHOLDER } from '../src/constants';
import { FilterExpression, parseFilter } from '../src/filter';
import {  State } from '../src/state';

export class LogControl {
  private root : HTMLDivElement;
  private search: HTMLInputElement;

  constructor(private state: State) {
    this.root = document.createElement('div');
    this.root.id = 'log-control';

    // Create the search box.
    this.search = document.createElement('input');
    this.search.id = 'search';
    this.search.type = 'text';
    this.search.placeholder = SEARCH_PLACEHOLDER;
    if (this.state.currentFilterText.length > 0) {
      this.search.value = this.state.currentFilterText;
    }

    this.search.addEventListener('keypress', (e) => {
      const event = e as KeyboardEvent;
      if (event.key === 'Enter') {
        const searchText = this.search.value.trim();
        if (searchText.length === 0) {
          this.state.registerFilter(new FilterExpression([]), '');
        } else {
          const searchText = this.search.value.trim();
          const filters = parseFilter(searchText);
          if (filters) {
            this.state.registerFilter(filters, searchText);
          }
        }
      }
    });

    this.root.appendChild(this.search);
  }

  public reset() {
    this.search.value = '';
  }

  get element() : HTMLDivElement {
    return this.root;
  }
}
