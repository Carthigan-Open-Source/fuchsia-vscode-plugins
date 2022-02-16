// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { MAX_LOGS, NANOS_IN_SECOND, SELECT_ALL_ID, SELECT_ALL_TEXT } from "./constants";
import { FfxLogData, LogData, LogPayload } from "./log_data";
import { State } from "./state";

export class LoggingView {
  private monikerSelect : Element;
  private logList : Element;

  constructor(private state: State, private root: HTMLElement) {
    // Initialize the UI elements.
    this.monikerSelect = this._initLogControl();
    this.logList = this._initLogList();

    this.monikerSelect.addEventListener('change', (event) => {
      // @ts-ignore: value does exist under EventTarget
      this._onMonikerSelectChange(event.target.value);
    });
  }

  /**
   * @returns the moniker <select> element.
   */
  private _initLogControl() : Element {
    // Create the wrapper <div> for the log controls.
    const logControl = document.createElement('div');
    logControl.id = 'log-control';
    this.root.appendChild(logControl);

    // Create the search box.
    const search = document.createElement('input');
    search.id = 'search';
    search.type = 'text';
    search.placeholder = 'Search and filter logs... (TODO)';
    logControl.appendChild(search);

    // Create the <label> for the moniker <select>.
    const monikerLabel = document.createElement('label');
    monikerLabel.setAttribute('for', 'moniker');
    monikerLabel.innerText = 'Moniker:';
    logControl.appendChild(monikerLabel);

    // Create the moniker <select>
    let monikerSelect = document.createElement('select');
    monikerSelect.setAttribute('name', 'moniker');

    // Initialize moniker dropdown with current state.
    const { id, value } = this.state.getSelectedInfo('moniker');
    this._appendOption(monikerSelect, SELECT_ALL_TEXT, SELECT_ALL_ID, id === SELECT_ALL_ID);
    if (id !== SELECT_ALL_ID) {
      this._appendOption(monikerSelect, value, id, true);
    }

    logControl.appendChild(monikerSelect);
    return monikerSelect;
  }

  /**
   * @return the log list
   */
  private _initLogList() : Element {
    let logList = document.createElement('div');
    logList.id = 'logs-list';
    this.root.appendChild(logList);
    return logList;
  }

  /**
   * Appends a log to the current list of logs
   */
  public addLog(log: FfxLogData) {
    // TODO(fxbug.dev/93271): handle symbolized logs and other stuff that `ffx` might be wrapping.
    const targetLog = log.data.TargetLog;
    if (targetLog) {
      const { monikerId, isNew: isNewMoniker } = this.state.trackLogMoniker(targetLog);
      const logsToDrop = this.logList.children.length - MAX_LOGS;
      for (let i = -1; i < logsToDrop; i++) {
        this._popLogElement();
      }
      this._appendLogElement(targetLog, monikerId);
      if (isNewMoniker) {
        this._appendOption(this.monikerSelect, targetLog.moniker, monikerId, false);
      }
      // TODO(fxbug.dev/93811): do not scroll if the user is viewing the logs.
      window.scrollTo(-1, document.body.scrollHeight);
    }
  }

  private _onMonikerSelectChange(selectedValue: string) {
    if (selectedValue === SELECT_ALL_ID) {
      this.state.setSelectedMonikerId(SELECT_ALL_ID);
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

  private _appendOption(select: Element, text: string, value: string, selected: boolean) {
    let option = document.createElement('option');
    option.text = text;
    option.value = value;
    option.selected = selected;
    select.appendChild(option);
  }

  private _appendLogElement(log: LogData, monikerId: string) {
    const p = document.createElement('p');
    p.classList.add('log-entry');
    p.classList.add(...this._getLogEntryClasses(log));
    p.innerText = this._formatLogText(log);
    p.hidden = !this.state.shouldShow('moniker', monikerId);
    p.setAttribute('data-moniker-id', monikerId);
    this.logList.appendChild(p);
  }

  private _popLogElement() {
    this.logList.removeChild(this.logList.children[-1]);
  }

  private _formatLogText(logData: LogData) : string {
    const metadata = logData.metadata;
    const ts = this._formatMonotonic(metadata.timestamp);
    const severity = metadata.severity.toUpperCase();
    const pid = metadata.pid ?? '';
    const tid = metadata.tid ?? '';
    const tags = (metadata.tags ?? []).join(', ');
    const moniker = logData.moniker;
    const msg = this._formatLogPayload(logData['payload']!);
    return `[${ts}][${pid}][${tid}][${moniker}][${tags}][${severity}] ${msg}`;
  }

  private _getLogEntryClasses(logData: LogData): string[] {
    const severityClass = this._getSeverityClass(logData);
    if (severityClass) {
      return [severityClass];
    }
    return [];
  }

  private _getSeverityClass(logData: LogData) : string {
    const severity = logData.metadata.severity;
    return `log-${severity?.toLowerCase()}`;
  }

  private _formatMonotonic(ts: number) : string {
    const seconds = ts / NANOS_IN_SECOND;
    return seconds.toFixed(2).padStart(9, '0');
  }

  private _formatLogPayload(logPayload: LogPayload) {
    let result = '';
    const root = logPayload.root;
    if (root.message) {
      result += root.message.value;
    }
    if (root.keys) {
      result += Object.entries(root.keys).map(([k, v]) => `${k}=${v}`).join(' ');
    }
    if (root.printf) {
      const args = root.printf.args.join(', ');
      result += `${root.printf.format} args=[${args}]`;
    }
    return result;
  }
}
