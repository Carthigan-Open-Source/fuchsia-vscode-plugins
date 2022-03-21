// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../constants';
import { Category, State } from '../state';

export class LogControl extends EventTarget {
  private root : HTMLDivElement;
  private select: Record<Category, HTMLSelectElement>;

  constructor(private state: State) {
    super();

    this.root = document.createElement('div');
    this.root.id = 'log-control';

    // Create the <label> for the moniker <select>.
    const monikerLabel = document.createElement('label');
    monikerLabel.setAttribute('for', 'moniker');
    monikerLabel.innerText = constant.MONIKER_FILTER_LABEL;
    this.root.appendChild(monikerLabel);

    // Create the moniker <select>
    let monikerSelect = document.createElement('select');
    monikerSelect.setAttribute('name', 'moniker');
    this.select = { moniker:  monikerSelect };

    // Initialize moniker dropdown with current state.
    const { id, value } = this.state.getSelectedInfo('moniker');
    this.appendOption(
      'moniker',
      constant.SELECT_ALL_TEXT,
      constant.SELECT_ALL_ID,
      id === constant.SELECT_ALL_ID
    );
    if (id !== constant.SELECT_ALL_ID) {
      this.appendOption('moniker', value, id, true);
    }

    this.root.appendChild(monikerSelect);

    monikerSelect.addEventListener('change', (event) => {
      this.dispatchEvent(new CustomEvent('change', {
        detail: {
          category: 'moniker',
          // @ts-ignore: value is present
          value: event.target.value,
        }
      }));
    });
  }

  get element() : HTMLDivElement {
    return this.root;
  }

  public appendOption(category: Category, text: string, value: string, selected: boolean) {
    let option = document.createElement('option');
    option.text = text;
    option.value = value;
    option.selected = selected;
    this.select[category].appendChild(option);
  }
}
