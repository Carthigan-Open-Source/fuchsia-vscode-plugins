// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../src/constants';
import { FfxLogData, LogData } from '../src/log_data';
import { Filter } from '../src/filter';
import { formatFfxEvent, formatLogText, formatMalformedLog } from '../src/format_log_text';
import { State } from '../src/state';

export class LogList {
  private logList: Element;
  private hasPreviousLog: boolean = false;

  constructor(private state: State) {
    this.logList = this.initLogList();
    this.state.addEventListener('filterChange', (e) => {
      const event = e as CustomEvent;
      const filters : Filter[] = event.detail.filters;
      if (filters.length === 0) {
        for (const element of this.logList.children) {
          element.removeAttribute('hidden');
        }
      } else {
        for (const element of this.logList.children) {
          if (!filters.every((f) => f.accepts(element))) {
            element.setAttribute('hidden', '');
          } else {
            element.removeAttribute('hidden');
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
    if (log.data.TargetLog !== undefined) {
      this.addLogElement(
        attributes(log.data.TargetLog),
        formatLogText(log.data.TargetLog, undefined),
      );
      this.hasPreviousLog = true;
    } else if (log.data.FfxEvent !== undefined) {
      this.addLogElement(
        {moniker: constant.FFX_MONIKER},
        formatFfxEvent(log.data.FfxEvent, log.timestamp, this.hasPreviousLog),
      );
    } else if (log.data.MalformedTargetLog !== undefined) {
      this.addLogElement({}, formatMalformedLog(log.data.MalformedTargetLog));
    } else if (log.data.SymbolizedTargetLog !== undefined) {
      const logData = log.data.SymbolizedTargetLog[0];
      const symbolized = log.data.SymbolizedTargetLog[1];
      this.addLogElement(
        attributes(logData),
        formatLogText(logData, symbolized),
      );
    }
  }

  /**
   * Resets the state and contents of the webview to contain nothing.
   * The persistent state is maintained as that represents user selections.
   */
  public reset() {
    this.logList.innerHTML = '';
  }

  /**
   * @return the log list
   */
  private initLogList(): Element {
    let logList = document.createElement('div');
    logList.id = 'log-list';
    return logList;
  }

  private addLogElement(attributes: Record<string, string>, logText: string) {
    const logsToDrop = this.logList.children.length - constant.MAX_LOGS;
    for (let i = 0; i < logsToDrop; i++) {
      this.popLogElement();
    }
    this.appendLogElement(logText, attributes);
    // TODO(fxbug.dev/93811): do not scroll if the user is viewing the logs.
    window.scrollTo(-1, document.body.scrollHeight);
  }

  private appendLogElement(log: string, attributes: Record<string, string>) {
    const p = document.createElement('p');
    p.classList.add('log-entry');
    p.innerText = log;
    for (const attributeName in attributes) {
      p.setAttribute(`data-${attributeName}`, attributes[attributeName]);
    }
    if (!this.filtersAllow(p)) {
      p.setAttribute('hidden', '');
    }
    this.logList.appendChild(p);
  }

  private popLogElement() {
    this.logList.removeChild(this.logList.children[-1]);
  }

  private filtersAllow(el: Element) {
    return this.state.currentFilters.length === 0
        || this.state.currentFilters.every((f) => f.accepts(el));
  }
}

function attributes(data: LogData): Record<string, string> {
  // TODO(fxbug.dev/93310): pass all attributes.
  return {
    moniker: data.moniker,
    severity: data.metadata.severity.toLowerCase(),
  };
}
