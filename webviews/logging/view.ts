// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from './constants';
import { LogControl } from './components/log_control';
import { FfxLogData, LogData } from './log_data';
import { formatFfxEvent, formatLogText, formatMalformedLog } from './format_log_text';
import { State } from './state';

export class LoggingView {
  private logList: Element;
  private logControl: LogControl;
  private hasPreviousLog: boolean = false;

  constructor(private state: State, private root: HTMLElement) {
    // Initialize the UI elements.
    this.logControl = this.initLogControl();
    this.logList = this.initLogList();
  }

  /**
   * Appends a log to the current list of logs
   */
  public addLog(log: FfxLogData) {
    // TODO(fxbug.dev/93271): handle symbolized logs and other stuff that `ffx` might be wrapping.
    if (log.data.TargetLog !== undefined) {
      this.addLogElement(
        log.data.TargetLog.moniker,
        formatLogText(log.data.TargetLog, undefined),
        this.getLogEntryClasses(log.data.TargetLog)
      );
      this.hasPreviousLog = true;
    } else if (log.data.FfxEvent !== undefined) {
      this.addLogElement(
        constant.FFX_MONIKER,
        formatFfxEvent(log.data.FfxEvent, log.timestamp, this.hasPreviousLog),
        []);
    } else if (log.data.MalformedTargetLog !== undefined) {
      this.addLogElement(
        undefined, formatMalformedLog(log.data.MalformedTargetLog), ['log-malformed']);
    } else if (log.data.SymbolizedTargetLog !== undefined) {
      const logData = log.data.SymbolizedTargetLog[0];
      const symbolized = log.data.SymbolizedTargetLog[1];
      this.addLogElement(
        logData.moniker,
        formatLogText(logData, symbolized),
        this.getLogEntryClasses(logData)
      );
    }
  }

  /**
   * Resets the state and contents of the webview to contain nothing.
   * The persistent state is maintained as that represents user selections.
   */
  public reset() {
    this.state.reset();
    this.logList.remove();
    this.logControl.element.remove();

    this.logControl = this.initLogControl();
    this.logList = this.initLogList();
  }

  /**
   * @return the log list
   */
  private initLogList(): Element {
    let logList = document.createElement('div');
    logList.id = 'logs-list';
    this.root.appendChild(logList);
    return logList;
  }

  private addLogElement(moniker: string | undefined, logText: string, classes: string[]) {
    const { monikerId, isNew: isNewMoniker } = (moniker !== undefined)
      ? this.state.trackLogMoniker(moniker)
      : { monikerId: undefined, isNew: false };
    const logsToDrop = this.logList.children.length - constant.MAX_LOGS;
    for (let i = -1; i < logsToDrop; i++) {
      this.popLogElement();
    }
    this.appendLogElement(logText, monikerId, classes);
    if (isNewMoniker) {
      this.logControl.appendOption('moniker', moniker!, monikerId!, false);
    }
    // TODO(fxbug.dev/93811): do not scroll if the user is viewing the logs.
    window.scrollTo(-1, document.body.scrollHeight);
  }

  private onMonikerSelectChange(selectedValue: string) {
    if (selectedValue === constant.SELECT_ALL_ID) {
      this.state.setSelectedMonikerId(constant.SELECT_ALL_ID);
      for (const element of this.logList.children) {
        element.removeAttribute('hidden');
      }
    } else {
      this.state.setSelectedMonikerId(selectedValue);
      for (const element of this.logList.children) {
        if (element.getAttribute('data-moniker-id') === selectedValue) {
          element.removeAttribute('hidden');
        } else {
          element.setAttribute('hidden', '');
        }
      }
    }
  }

  private initLogControl(): LogControl {
    const logControl = new LogControl(this.state);
    logControl.addEventListener('change', (event) => {
      // @ts-ignore
      if (event.detail.category === 'moniker') {
        // @ts-ignore
        this.onMonikerSelectChange(event.detail.value);
      }
    });
    this.root.appendChild(logControl.element);
    return logControl;
  }

  private appendLogElement(log: string, monikerId: string | undefined, classes: string[]) {
    const p = document.createElement('p');
    p.classList.add('log-entry');
    p.classList.add(...classes);
    p.innerText = log;
    if (monikerId !== undefined) {
      p.hidden = !this.state.shouldShow('moniker', monikerId);
      p.setAttribute('data-moniker-id', monikerId);
    }
    this.logList.appendChild(p);
  }

  private popLogElement() {
    this.logList.removeChild(this.logList.children[-1]);
  }

  private getLogEntryClasses(logData: LogData): string[] {
    const severityClass = this.getSeverityClass(logData);
    if (severityClass) {
      return [severityClass];
    }
    return [];
  }

  private getSeverityClass(logData: LogData): string {
    const severity = logData.metadata.severity;
    return `log-${severity?.toLowerCase()}`;
  }
}
