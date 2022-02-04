// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

//@ts-check

// This script will be run within the webview itself
// It cannot access the main VS Code APIs directly.
(function () {
  // eslint-disable-next-line max-len
  /** @ts-ignore @type {{getState: function():any, setState: function(any):void, postMessage: function(any):void }} */
  const vscode = acquireVsCodeApi();

  const oldState = vscode.getState() || { logs: [] };
  updateLogs(oldState.logs);

  // Handle messages sent from the extension to the webview
  window.addEventListener('message', event => {
    const message = event.data;
    switch (message.type) {
    case 'addLog':
      addLog(message.log);
      break;
    }
  });

  /**
   * Appends a log to the current list of logs
   * @param {string} log
   */
  function addLog(log) {
    const ul = document.querySelector('.logs-list');
    appendLog(ul, log);
  }

  /**
   *
   * @param {[string]} logs
   */
  function updateLogs(logs) {
    const ul = document.querySelector('.logs-list');
    for (const log in logs) {
      appendLog(ul, log);
    }
    vscode.setState({ logs });
  }

  /**
   *
   * @param {Element} ul
   * @param {string} log
   */
  function appendLog(ul, log) {
    const li = document.createElement('li');
    li.className = 'log-entry';
    const logDiv = document.createElement('div');
    logDiv.className = 'log';
    logDiv.innerText = log;
    li.appendChild(logDiv);
    ul.appendChild(li);
    window.scrollTo(0,document.body.scrollHeight);
  }
}());


