// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from '../src/constants';
import { FfxLogData, LogData } from '../src/log_data';
import { FilterExpression } from '../src/filter';
import { formatFfxEvent, formatLogText, formatMalformedLog } from '../src/format_log_text';
import { State } from '../src/state';

export class LogList {
  private logList: Element;
  private hasPreviousLog: boolean = false;

  constructor(private state: State) {
    this.logList = this.initLogList();
    this.state.addEventListener('filterChange', (e) => {
      const event = e as CustomEvent;
      const filter: FilterExpression = event.detail.filter;
      if (filter.isEmpty()) {
        for (const element of this.logList.children) {
          element.removeAttribute('hidden');
        }
      } else {
        for (const element of this.logList.children) {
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
    if (log.data.TargetLog !== undefined) {
      this.addLogElement(
        createAttributes(log.data.TargetLog),
        formatLogText(log.data.TargetLog, undefined),
      );
      this.hasPreviousLog = true;
    } else if (log.data.FfxEvent !== undefined) {
      this.addLogElement(
        { moniker: constant.FFX_MONIKER },
        formatFfxEvent(log.data.FfxEvent, log.timestamp, this.hasPreviousLog),
      );
    } else if (log.data.MalformedTargetLog !== undefined) {
      this.addLogElement({}, formatMalformedLog(log.data.MalformedTargetLog));
    } else if (log.data.SymbolizedTargetLog !== undefined) {
      const logData = log.data.SymbolizedTargetLog[0];
      const symbolized = log.data.SymbolizedTargetLog[1];
      this.addLogElement(
        createAttributes(logData),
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
    this.logList.scrollTo(-1, this.logList.scrollHeight);
  }

  private appendLogElement(log: string, attributes: Record<string, string>) {
    const element = createLogItem(log, attributes);
    if (!this.filtersAllow(element)) {
      element.setAttribute('hidden', '');
    }
    this.logList.appendChild(element);
  }

  private popLogElement() {
    this.logList.removeChild(this.logList.children[-1]);
  }

  private filtersAllow(el: Element) {
    return this.state.currentFilter.accepts(el);
  }
}

const COMPONENT_URL_REGEX = /fuchsia-(pkg|boot):\/\/[^\/]*\/([^\\]*).*#meta\/(.+\.cmx?)/;

function createAttributes(data: LogData): Record<string, any> {
  let attrs : Record<string, any> = {
    moniker: data.moniker,
    severity: data.metadata.severity.toLowerCase(),
  };
  if (data.metadata.tags) {
    attrs['tags'] = `${data.metadata.tags.length}`;
    for (let i = 0; i < data.metadata.tags.length; i++) {
      attrs[`tag-${i}`] = data.metadata.tags[i];
    }
  }
  const urlResult = COMPONENT_URL_REGEX.exec(data.metadata.component_url);
  if (urlResult) {
    if (urlResult[2]) {
      attrs['package-name'] =  urlResult[2];
    }
    if (urlResult[3]) {
      attrs['manifest'] =  urlResult[3];
    }
  }
  if (data.payload.root.message) {
    attrs['message'] = data.payload.root.message.value;
  }
  if (data.payload.root.printf) {
    attrs['message'] = `${data.payload.root.printf} [${data.payload.root.printf.args.join(', ')}]`;
  }
  for (const [key, value] of Object.entries(data.payload.root.keys ?? {})) {
    attrs[`custom-${key}`] = value;
  }
  return attrs;
}

export function createLogItem(log: string, attributes: Record<string, any>): HTMLElement {
  const p = document.createElement('p');
  p.classList.add('log-entry');
  p.innerText = log;
  for (const attributeName in attributes) {
    p.setAttribute(`data-${attributeName}`, attributes[attributeName]);
  }
  return p;
}
