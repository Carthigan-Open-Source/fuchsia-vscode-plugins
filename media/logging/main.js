// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

//@ts-check

// This script will be run within the webview itself
// It cannot access the main VS Code APIs directly.
(function () {
  const NANOS_IN_SECOND = 1_000_000_000;
  // TODO(fxbug.dev/93276): make this configurable.
  const MAX_LOGS = 10_000;

  /**
   * Wrapper around the VSCode state encapsulating common operations.
   */
  class State {
    /**
     * Create a new state object.
     */
    constructor() {
      // eslint-disable-next-line max-len
      /** @ts-ignore @type {{getState: function():any, setState: function(any):void, postMessage: function(any):void }} */
      this.vscode = acquireVsCodeApi();
      this.vscode.setState(this._empty());
    }

    /**
     * Get all the logs currently stored in the state.
     */
    get visibleLogs() {
      let state = this._stateOrDefault();
      return state.logs.filter((log) => this._shouldShow(state, log));
    }

    /**
     * Add a log to the state.
     * @param {Object} log: Log to add
     * @returns {Object} Returns the number of logs that were removed and whether or not its the
     * first time the moniker appears.
     */
    addLog(log) {
      let state = this._stateOrDefault();
      let removed = 0;
      while (state.logs.length >= MAX_LOGS) {
        state.shift();
        removed++;
      }
      state.logs.push(log);
      const newMoniker = this._addMoniker(state, log.moniker);
      this.vscode.setState(state);
      return { removed, newMoniker };
    }

    /**
     * Checks whether the given log should be displayed given the configured filters.
     * @param {Object} log
     * @returns true if the filters allow the log to be displayed.
     */
    shouldShow(log) {
      let state = this._stateOrDefault();
      return this._shouldShow(state, log);
    }

    /**
     * Adds a filter on a given field.
     * @param {string} field : the field to be filtered on (for example, moniker)
     * @param {*} acceptedValue : the value to be compared for equality in the given field.
     */
    addFilter(field, acceptedValue) {
      let state = this._stateOrDefault();
      state.filters[field] = acceptedValue;
      this.vscode.setState(state);
    }

    /**
     * Removes all filtering on the given field.
     * @param {string} field
     */
    removeFilter(field) {
      let state = this._stateOrDefault();
      delete state.filters[field];
      this.vscode.setState(state);
    }

    _shouldShow(activeState, log) {
      // TODO(fxbug.dev/93310): support other filters.
      if (activeState.filters['moniker'] !== undefined) {
        return activeState.filters.moniker === log.moniker;
      }
      return true;
    }

    _addMoniker(state, moniker) {
      const oldSize = state.monikers.size;
      state.monikers.add(moniker);
      const newSize = state.monikers.size;
      return newSize !== oldSize;
    }

    _empty() {
      return { logs: [], monikers: new Set(), filters: {} };
    }

    _stateOrDefault() {
      return this.vscode.getState() || this._empty();
    }
  }

  let state = new State();
  const monikerSelect = document.querySelector('#moniker-filter');
  const logList = document.querySelector('#logs-list');

  // Handle messages sent from the extension to the webview
  window.addEventListener('message', event => {
    const message = event.data;
    switch (message.type) {
    case 'addLog':
      addLog(JSON.parse(message.log));
      break;
    }
  });

  monikerSelect.addEventListener('change', (event) => {
    // @ts-ignore: value does exist under EventTarget
    if (event.target.value === '*') {
      state.removeFilter('moniker');
    } else {
      // @ts-ignore
      state.addFilter('moniker', event.target.value);
    }
    rerender();
  });

  /**
   * Re-renders the log stream.
   */
  function rerender() {
    logList.innerHTML = '';
    for (const log of state.visibleLogs) {
      appendLogElement(log);
    }
  }

  /**
   * Appends a log to the current list of logs
   * @param {string} log
   */
  function addLog(log) {
    // TODO(fxbug.dev/93272): handle symbolized logs and other stuff that `ffx` might be wrapping.
    const targetLog = log['data']['TargetLog'];
    if (targetLog) {
      const { newMoniker, removed } = state.addLog(targetLog);
      for (let i = 0; i < removed; i++) {
        popLogElement();
      }
      if (state.shouldShow(targetLog)) {
        appendLogElement(targetLog);
      }
      if (newMoniker) {
        let option = document.createElement('option');
        option.text = targetLog.moniker;
        option.value = targetLog.moniker;
        monikerSelect.appendChild(option);
      }
    }
  }

  /**
   * Displays a new log in the log container.
   *
   * @param {Object} log: the log response to be added.
   */
  function appendLogElement(log) {
    const p = document.createElement('p');
    p.classList.add('log-entry');
    p.classList.add(...getLogEntryClasses(log));
    p.innerText = formatLogText(log);
    logList.appendChild(p);
    window.scrollTo(0, document.body.scrollHeight);
  }

  /**
   * Removes the oldest log in the list.
   */
  function popLogElement() {
    logList.removeChild(logList.children[0]);
  }

  /**
   * Formats a single log response into a textual representation.
   *
   * @param {Object} logData: the log data response
   * @returns  {string} the string representation of the given log data.
   */
  function formatLogText(logData) {
    let ts = formatMonotonic(logData.metadata.timestamp);
    let severity = logData.metadata.severity.toUpperCase();
    let pid = logData.metadata.pid;
    let tid = logData.metadata.tid;
    let tags = logData.metadata.tags.join(', ');
    let moniker = logData.moniker;
    let msg = formatLogPayload(logData.payload);
    return `[${ts}][${pid}][${tid}][${moniker}][${tags}][${severity}] ${msg}`;
  }

  /**
   * Infers classes that the element holding the log data must have. For example, to change the log
   * color to the color associated with some severity.
   *
   * @param {Object} logData
   * @returns  {string[]} the list of classes
   */
  function getLogEntryClasses(logData) {
    const severityClass = getSeverityClass(logData);
    if (severityClass) {
      return [severityClass];
    }
    return [];
  }

  /**
   * Constructs a string with the class name associated with the given log data severity.
   *
   * @param {Object} logData
   * @returns  the class associated with the log data severity.
   */
  function getSeverityClass(logData) {
    const severity = logData.metadata.severity;
    if (severity) {
      return `log-${severity.toLowerCase()}`;
    }
    return undefined;
  }

  /**
   * Formats the given monotonic timestamp into partial seconds.
   * @param {number} ts timestamp to format
   * @returns {string} formatted timestamp
   */
  function formatMonotonic(ts) {
    const seconds = ts / NANOS_IN_SECOND;
    return seconds.toFixed(3).padStart(9, '0');
  }

  /**
   * Formats the message contained in a log payload.
   *
   * @param {Object} logPayload
   * @returns {string} Textual represenation of the structured log payload.
   */
  function formatLogPayload(logPayload) {
    let result = '';
    const root = logPayload.root;
    if (root.message) {
      result += root.message.value;
    }
    if (root.keys) {
      result += Object.entries(root.keys).map(([k, v]) => `${k}=${v}`).join(' ');
    }
    if (root.printf) {
      const args = root.args.join(', ');
      result += `${root.prtinf.format} args=[${args}]`;
    }
    return result;
  }
}());
