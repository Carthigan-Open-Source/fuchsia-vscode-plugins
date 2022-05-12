// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { LogList } from './log_list';

/**
 * Class to create action buttons that control the log list webview.
 */
export class LogViewActions {
  private root: HTMLDivElement;
  private clear: HTMLDivElement;

  /**
   * Initializes the view containing buttons such as clear logs.
   *
   * @param {LogList} logList The log list webview.
   */
  constructor(private logList: LogList) {
    this.root = document.createElement('div');
    this.root.id = 'log-view-actions';

    // Clear Logs Button
    this.clear = document.createElement('div');
    this.clear.id = 'clear';
    this.clear.title = 'Clear Logs';
    this.clear.classList.add('material-icons');
    this.clear.classList.add('md-18');
    this.clear.innerText = 'delete';

    // Clear logs onclick
    this.clear.addEventListener('click', (e) => {
      this.logList.reset();
    });

    // TODO(fxbug.dev/99730): Save/Load Filter Button

    // TODO(fxbug.dev/95332): Field Visibility Dropdown

    this.root.appendChild(this.clear);
  }

  /**
   * Returns the core element.
   */
  get element(): HTMLDivElement {
    return this.root;
  }



}
