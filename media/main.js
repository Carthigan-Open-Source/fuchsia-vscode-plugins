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
     * Add a log to the state.
     * @param {Object} log: Log to add
     * @returns {number} Returns the number of logs that were removed.
     */
    addLog(log) {
      let state = this._stateOrDefault();
      let removed = 0;
      while (state.logs.length >= MAX_LOGS) {
        state.shift();
        removed++;
      }
      state.logs.push(log);
      this.vscode.setState(state);
      return removed;
    }

    _empty() {
      return { logs: [], monikers: new Set(), filters: {} };
    }

    _stateOrDefault() {
      return this.vscode.getState() || this._empty();
    }
  }

  let state = new State();
  const logList = document.querySelector('#logs-list');

  // Handle messages sent from the extension to the webview
  window.addEventListener('message', event => {
    const message = event.data;
    switch (message.type) {
    case 'addLog':
      // TODO(fxbug.dev/93271): this is parsing the raw stream coming from
      // `ffx log --machine output` which may carry more than one log. This appears to be enough,
      // but there might be cases where it isn't.
      for (const log of message.log.trim().split('\n')) {
        addLog(JSON.parse(log));
      }
      break;
    }
  });

  /**
   * Appends a log to the current list of logs
   * @param {string} log
   */
  function addLog(log) {
    // TODO(fxbug.dev/93272): handle symbolized logs and other stuff that `ffx` might be wrapping.
    const targetLog = log['data']['TargetLog'];
    if (targetLog) {
      const removed = state.addLog(log);
      for (let i = 0; i < removed; i++) {
        popLogElement();
      }
      appendLogElement(targetLog);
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
