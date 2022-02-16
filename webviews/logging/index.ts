// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { MAX_LOGS, NANOS_IN_SECOND, SELECT_ALL_ID, SELECT_ALL_TEXT } from "./constants";
import { FfxLogData, LogData, LogPayload } from "./log_data";
import { State } from "./state";
import './main.css';

//@ts-check

// This script will be run within the webview itself
// It cannot access the main VS Code APIs directly.
(function () {
  let state = new State();
  const monikerSelect = document.querySelector('#moniker-filter')!;
  const logList = document.querySelector('#logs-list')!;

  // Initialize moniker dropdown with current state.
  const { id: selectedMonikerId, value: selectedMoniker } = state.getSelectedInfo('moniker');
  initializeDropdown(monikerSelect, selectedMoniker, selectedMonikerId);

  // Handle messages sent from the extension to the webview
  window.addEventListener('message', event => {
    const message = event.data;
    switch (message.type) {
      case 'addLog':
        addLog(JSON.parse(message.log));
        break;
    }
  });

  monikerSelect?.addEventListener('change', (event) => {
    // @ts-ignore: value does exist under EventTarget
    const selectedValue = event.target.value;
    if (selectedValue === SELECT_ALL_ID) {
      state.setSelectedMonikerId(SELECT_ALL_ID);
      for (const element of logList.children) {
        element.removeAttribute('hidden');
      }
    } else {
      state.setSelectedMonikerId(selectedValue);
      for (const element of logList.children) {
        if (element.getAttribute('data-moniker-id') === selectedValue) {
          element.removeAttribute('hidden');
        } else {
          element.setAttribute('hidden', '');
        }
      }
    }
  });

  /**
   * Appends a log to the current list of logs
   */
  function addLog(log: FfxLogData) {
    // TODO(fxbug.dev/93271): handle symbolized logs and other stuff that `ffx` might be wrapping.
    const targetLog = log.data.TargetLog;
    if (targetLog) {
      const { monikerId, isNew: isNewMoniker } = state.trackLogMoniker(targetLog);
      const logsToDrop = logList.children.length - MAX_LOGS;
      for (let i = -1; i < logsToDrop; i++) {
        popLogElement();
      }
      appendLogElement(targetLog, monikerId, state.shouldShow('moniker', monikerId));
      if (isNewMoniker) {
        appendOption(monikerSelect, targetLog.moniker, monikerId, false);
      }
      // TODO(fxbug.dev/93811): do not scroll if the user is viewing the logs.
      window.scrollTo(-1, document.body.scrollHeight);
    }
  }

  function initializeDropdown(select: Element, text: string, value: string) {
    appendOption(select, SELECT_ALL_TEXT, SELECT_ALL_ID, value === SELECT_ALL_ID);
    if (value !== SELECT_ALL_ID) {
      appendOption(select, text, value, true);
    }
  }

  /**
   * Appends a new option to a <select>.
   */
  function appendOption(select: Element, text: string, value: string, selected: boolean) {
    let option = document.createElement('option');
    option.text = text;
    option.value = value;
    option.selected = selected;
    select.appendChild(option);
  }

  /**
   * Displays a new log in the log container.
   */
  function appendLogElement(log: LogData, monikerId: string, isVisible: boolean) {
    const p = document.createElement('p');
    p.classList.add('log-entry');
    p.classList.add(...getLogEntryClasses(log));
    p.innerText = formatLogText(log);
    p.hidden = !isVisible;
    p.setAttribute('data-moniker-id', monikerId);
    logList.appendChild(p);
  }

  /**
   * Removes the oldest log in the list.
   */
  function popLogElement() {
    logList.removeChild(logList.children[-1]);
  }

  /**
   * Formats a single log response into a textual representation.
   */
  function formatLogText(logData: LogData) : string {
    const metadata = logData.metadata;
    const ts = formatMonotonic(metadata.timestamp);
    const severity = metadata.severity.toUpperCase();
    const pid = metadata.pid ?? '';
    const tid = metadata.tid ?? '';
    const tags = (metadata.tags ?? []).join(', ');
    const moniker = logData.moniker;
    const msg = formatLogPayload(logData['payload']!);
    return `[${ts}][${pid}][${tid}][${moniker}][${tags}][${severity}] ${msg}`;
  }

  /**
   * Infers classes that the element holding the log data must have. For example, to change the log
   * color to the color associated with some severity.
   */
  function getLogEntryClasses(logData: LogData): string[] {
    const severityClass = getSeverityClass(logData);
    if (severityClass) {
      return [severityClass];
    }
    return [];
  }

  /**
   * Constructs a string with the class name associated with the given log data severity.
   */
  function getSeverityClass(logData: LogData) : string {
    const severity = logData.metadata.severity;
    return `log-${severity?.toLowerCase()}`;
  }

  /**
   * Formats the given monotonic timestamp into partial seconds.
   */
  function formatMonotonic(ts: number) : string {
    const seconds = ts / NANOS_IN_SECOND;
    return seconds.toFixed(2).padStart(9, '0');
  }

  /**
   * Formats the message contained in a log payload.
   */
  function formatLogPayload(logPayload: LogPayload) {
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
}());
