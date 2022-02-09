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
  const SELECT_ALL_ID = '-1';
  const SELECT_ALL_TEXT = 'All';

  class Filter {
    constructor(values, id) {
      this.selectedId = id;
      this.values = values;
    }
  }

  /**
   * Wrapper around the state encapsulating common operations.
   *
   * Anything stored through `vscode.setState` will be persisted across editor restarts.
   * At the moment, we only persist the moniker that a user selected for filtering.
   */
  class State {
    /**
     * Create a new state object. This will load the previously set filters from storage.
     */
    constructor() {
      // eslint-disable-next-line max-len
      /** @ts-ignore @type {{getState: function():any, setState: function(any):void, postMessage: function(any):void }} */
      this.vscode = acquireVsCodeApi();
      const currentState = this._currentPersistentState();
      if (currentState.selectedFilters.moniker !== null) {
        this.filters = {
          moniker: new Filter([currentState.selectedFilters.moniker], '0'),
        };
      } else {
        this.filters = {
          moniker: new Filter([], SELECT_ALL_ID),
        };
      }
    }

    /**
     *
     * @param {Object} log
     * @return {{monikerId: string, isNew: boolean}}
     */
    trackLogMoniker(log) {
      const monikerId = this.filters.moniker.values.findIndex((element) => element === log.moniker);
      if (monikerId === -1) {
        this.filters.moniker.values.push(log.moniker);
        return {
          monikerId: `${state.filters.moniker.values.length - 1}`,
          isNew: true,
        };
      }
      return {
        monikerId: `${monikerId}`,
        isNew: false,
      };
    }

    /**
     * Checks whether an id in a category of filters is selected.
     *
     * @param {string} filterCategory the category of filters to check.
     * @param {string} id  the id of the filter value to check
     * @returns true if the id is selected for that category of filters.
     */
    shouldShow(filterCategory, id) {
      const filter = this.filters[filterCategory];
      return filter?.selectedId === SELECT_ALL_ID || filter?.selectedId === id;
    }

    /**
     * Stores the selected moniker in the persistent state.
     * @param {string} id
     */
    setSelectedMonikerId(id) {
      const selectedIndex = parseInt(id);
      if (id === SELECT_ALL_ID) {
        this.filters.moniker.selectedId = SELECT_ALL_ID;
        this._recordSelectedMoniker(null);
      } else if (selectedIndex < this.filters.moniker.values.length) {
        const moniker = this.filters.moniker.values[selectedIndex];
        this.filters.moniker.selectedId = id;
        this._recordSelectedMoniker(moniker);
      }
    }

    /**
     * Gets the filter category data.
     * @param {string} category  the filter category from which to fetch data
     */
    getSelectedInfo(category) {
      if (this.filters[category].selectedId === SELECT_ALL_ID) {
        return {id: SELECT_ALL_ID, value: SELECT_ALL_TEXT};
      }
      const selectedIndex = parseInt(this.filters[category].selectedId);
      return {
        id: this.filters[category].selectedId,
        value: this.filters[category].values[selectedIndex],
      };
    }

    /**
     * Updates persistent storage with the given moniker as selected.
     * @param {string|null} moniker
     */
    _recordSelectedMoniker(moniker) {
      let state = this._currentPersistentState();
      state.selectedFilters.moniker = moniker;
      this.vscode.setState(state);
    }

    /**
     * @return {{selectedFilters: {moniker: string}}}
     */
    _currentPersistentState() {
      return this.vscode.getState() || {
        selectedFilters: { moniker: null },
      };
    }
  }

  let state = new State();
  const monikerSelect = document.querySelector('#moniker-filter');
  const logList = document.querySelector('#logs-list');

  // Initialize moniker dropdown with current state.
  const {id: selectedMonikerId, value: selectedMoniker} = state.getSelectedInfo('moniker');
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

  monikerSelect.addEventListener('change', (event) => {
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
   * @param {string} log
   */
  function addLog(log) {
    // TODO(fxbug.dev/93272): handle symbolized logs and other stuff that `ffx` might be wrapping.
    const targetLog = log['data']['TargetLog'];
    if (targetLog) {
      const { monikerId, isNew: isNewMoniker } = state.trackLogMoniker(targetLog);
      const logsToDrop = logList.children.length - MAX_LOGS;
      for (let i = 0; i < logsToDrop; i++) {
        popLogElement();
      }
      appendLogElement(targetLog, monikerId, state.shouldShow('moniker', monikerId));
      if (isNewMoniker) {
        appendOption(monikerSelect, targetLog.moniker, monikerId, false);
      }
      // TODO(fxbug.dev/93812): do not scroll if the user is viewing the logs.
      window.scrollTo(0, document.body.scrollHeight);
    }
  }

  function initializeDropdown(select, text, value) {
    appendOption(select, SELECT_ALL_TEXT, SELECT_ALL_ID, value === SELECT_ALL_ID);
    if (value !== SELECT_ALL_ID) {
      appendOption(select, text, value, true);
    }
  }

  /**
   * Appends a new option to a <select>.
   *
   * @param {Element} select the select to which the new option will be appended.
   * @param {string} text the text that will be displayed
   * @param {string} value the value for the option
   * @param {boolean} selected whether or not the option should be selected.
   */
  function appendOption(select, text, value, selected) {
    let option = document.createElement('option');
    option.text = text;
    option.value = value;
    option.selected = selected;
    select.appendChild(option);
  }

  /**
   * Displays a new log in the log container.
   *
   * @param {Object} log: the log response to be added.
   * @param {string} monikerId: id of the moniker.
   * @param {boolean} isVisible: whether or not the log should be visible.
   */
  function appendLogElement(log, monikerId, isVisible) {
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
