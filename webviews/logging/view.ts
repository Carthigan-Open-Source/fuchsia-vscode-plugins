// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as constant from './constants';
import { FfxLogData, LogData } from './log_data';
import { formatFfxEvent, formatLogText, formatMalformedLog } from './format_log_text';
import { State } from './state';

export class LoggingView {
  private monikerSelect : Element;
  private logList : Element;
  private hasPreviousLog: boolean = false;

  constructor(private state: State, private root: HTMLElement) {
    // Initialize the UI elements.
    this.monikerSelect = this.initLogControl();
    this.logList = this.initLogList();

    this.monikerSelect.addEventListener('change', (event) => {
      // @ts-ignore: value does exist under EventTarget
      this.onMonikerSelectChange(event.target.value);
    });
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
    this.monikerSelect.remove();

    this.logList = this.initLogList();
    this.monikerSelect = this.initLogControl();
  }

  /**
   * @returns the moniker <select> element.
   */
  private initLogControl() : Element {
    // Create the wrapper <div> for the log controls.
    const logControl = document.createElement('div');
    logControl.id = 'log-control';
    this.root.appendChild(logControl);

    // Create the <label> for the moniker <select>.
    const monikerLabel = document.createElement('label');
    monikerLabel.setAttribute('for', 'moniker');
    monikerLabel.innerText = constant.MONIKER_FILTER_LABEL;
    logControl.appendChild(monikerLabel);

    // Create the moniker <select>
    let monikerSelect = document.createElement('select');
    monikerSelect.setAttribute('name', 'moniker');

    // Initialize moniker dropdown with current state.
    const { id, value } = this.state.getSelectedInfo('moniker');
    this.appendOption(
      monikerSelect,
      constant.SELECT_ALL_TEXT,
      constant.SELECT_ALL_ID,
      id === constant.SELECT_ALL_ID
    );
    if (id !== constant.SELECT_ALL_ID) {
      this.appendOption(monikerSelect, value, id, true);
    }

    logControl.appendChild(monikerSelect);
    return monikerSelect;
  }

  /**
   * @return the log list
   */
  private initLogList() : Element {
    let logList = document.createElement('div');
    logList.id = 'logs-list';
    this.root.appendChild(logList);
    return logList;
  }

  private addLogElement(moniker: string | undefined, logText: string, classes: string[]) {
    const { monikerId, isNew: isNewMoniker } = (moniker !== undefined)
      ? this.state.trackLogMoniker(moniker)
      : {monikerId: undefined, isNew: false};
    const logsToDrop = this.logList.children.length - constant.MAX_LOGS;
    for (let i = -1; i < logsToDrop; i++) {
      this.popLogElement();
    }
    this.appendLogElement(logText, monikerId, classes);
    if (isNewMoniker) {
      this.appendOption(this.monikerSelect, moniker!, monikerId!, false);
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

  private appendOption(select: Element, text: string, value: string, selected: boolean) {
    let option = document.createElement('option');
    option.text = text;
    option.value = value;
    option.selected = selected;
    select.appendChild(option);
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

  private getSeverityClass(logData: LogData) : string {
    const severity = logData.metadata.severity;
    return `log-${severity?.toLowerCase()}`;
  }
}
