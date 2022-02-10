// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { Stream } from 'stream';
import { Ffx } from '../ffx';
import { ChildProcessWithoutNullStreams } from 'child_process';

export class LoggingViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'vscode-fuchsia.loggingView';

  private _view?: vscode.WebviewView;
  private _process: ChildProcessWithoutNullStreams | undefined;

  constructor(
    private readonly _extensionUri: vscode.Uri,
    private readonly _ffx: Ffx,
  ) {
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext<unknown>,
    token: vscode.CancellationToken
  ): void | Thenable<void> {
    this._view = webviewView;
    this._process?.stderr.on('data', (data) => {
      // TODO(fxbug.dev/93316): properly display errors to the user.
      console.log(`ERROR: ${data}`);
    });

    webviewView.webview.options = {
      // Allow scripts in the webview
      enableScripts: true,

      localResourceRoots: [
        this._extensionUri
      ]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(data => {
      // TODO: no messages expected yet coming out of the webview.
    });

    this._view.onDidChangeVisibility(() => {
      // Changing visibility triggers reconstruction of the webview, so we re-run ffx.
      if (this._view?.visible) {
        this._process = this._ffx.spawn(['--machine', 'json', 'log']);
        this._process?.stdout.on('data', (data) => {
          // TODO(fxbug.dev/93271): this is parsing the raw stream coming from
          // `ffx log --machine output` which may carry more than one log. This appears to be
          // enough, but there might be cases where it isn't.
          for (const logItem of `${data}`.trim().split('\n')) {
            this.addLog(logItem);
          }
        });
      } else {
        this._process?.kill();
      }
    });
  }

  public focusView() {
    if (!this._view?.visible) {
      this._view?.show();
    }
  }

  public addLog(log: string) {
    this._view?.webview.postMessage({ type: 'addLog', log });
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    // Get the local path to main script run in the webview, then convert it to a uri we can use in
    // the webview.
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'media', 'logging', 'main.js'));

    // Do the same for the stylesheet.
    const styleResetUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'media', 'reset.css'));
    const styleVSCodeUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'media', 'vscode.css'));
    const styleMainUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'media', 'logging', 'main.css'));

    // Use a nonce to only allow a specific script to be run.
    const nonce = this.getNonce();

    return `<!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <!--
          Use a content security policy to only allow loading images from https or from our
          extension directory, and only allow scripts that have a specific nonce.
        -->
        <meta http-equiv="Content-Security-Policy" content="default-src 'none';
            style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <link href="${styleResetUri}" rel="stylesheet">
        <link href="${styleVSCodeUri}" rel="stylesheet">
        <link href="${styleMainUri}" rel="stylesheet">

        <title>Fuchsia Logs</title>
      </head>
      <body>
        <div id="log-control">
          <input id="search" type="text" placeholder="Search and filter logs... (TODO)">
          <label for="moniker">Moniker:</select>
          <select id="moniker-filter" name="moniker"></select>
        </div>
        <div id="logs-list"></div>
        <script nonce="${nonce}" src="${scriptUri}"></script>
      </body>
      </html>`;
  }

  private getNonce() {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }
}