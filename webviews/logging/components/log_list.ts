// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../src/constants';
import { LogHeader } from './log_header';
import { LogRow } from './log_row';
import { FfxLogData } from '../src/log_data';
import { FilterExpression } from '../src/filter';
import { State } from '../src/state';

export class LogList {
  private logList: HTMLTableElement;
  private hasPreviousLog: boolean = false;

  constructor(private state: State) {
    this.logList = this.initLogList();
    this.state.addEventListener('filterChange', (e) => {
      const event = e as CustomEvent;
      const filter: FilterExpression = event.detail.filter;
      const logRows = Array.from(this.logList.children).slice(1);

      if (filter.isEmpty()) {
        for (const element of logRows) {
          element.removeAttribute('hidden');
        }
      } else {
        for (const element of logRows) {
          if (filter.accepts(element)) {
            element.removeAttribute('hidden');
          } else {
            element.setAttribute('hidden', '');
          }
        }
      }
    });
  }

  /**
   * Returns the core element.
   */
  get element() {
    return this.logList;
  }

  /**
   * Appends a log to the current list of logs
   */
  public addLog(log: FfxLogData) {
    this.addLogElement(log);
    this.hasPreviousLog = true;
  }

  /**
   * Resets the state and contents of the webview to contain nothing.
   * The persistent state is maintained as that represents user selections.
   */
  public reset() {
    this.logList.innerHTML = '';
    this.logList.appendChild(new LogHeader().element);
    this.hasPreviousLog = false;
  }

  /**
   * Initializes the element that contains the list of logs.
   *
   * @return the log list element.
   */
  private initLogList(): HTMLTableElement {
    let logList = document.createElement('table');
    logList.appendChild(new LogHeader().element);
    logList.id = 'log-list';
    return logList;
  }

  private addLogElement(log: FfxLogData) {
    const logsToDrop = this.logList.children.length - constant.MAX_LOGS;
    for (let i = 0; i < logsToDrop; i++) {
      this.popLogElement();
    }
    this.appendLogElement(log);
    // TODO(fxbug.dev/93811): do not scroll if the user is viewing the logs.
    this.logList.parentElement?.scrollTo(-1, this.logList.scrollHeight);
  }

  private appendLogElement(log: FfxLogData) {
    const newRow = new LogRow(log, this.hasPreviousLog);
    const element = newRow.element;
    if (!this.filtersAllow(element)) {
      element.setAttribute('hidden', '');
    }
    this.logList.appendChild(element);
    this.setMaxCellWidth(element);
  }

  private setMaxCellWidth(row: Element) {
    for (const cell of row.children) {
      let id = cell.id as keyof typeof constant.LOGS_HEADERS;
      let width = constant.LOGS_HEADERS[id].width ? parseInt(constant.LOGS_HEADERS[id].width) : 0;
      if (id === 'message') {
        return;
      }
      if (width < cell.scrollWidth) {
        constant.LOGS_HEADERS[id].width = cell.scrollWidth.toString();
      }
    }
  }

  private popLogElement() {
    this.logList.removeChild(this.logList.children[-1]);
  }

  private filtersAllow(el: Element) {
    return this.state.currentFilter.accepts(el);
  }
}
