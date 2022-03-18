// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import * as vscode from 'vscode';

import { createSandbox, createStubInstance, SinonSandbox } from 'sinon';

import { LoggingViewProvider, TOGGLE_LOG_VIEW_COMMAND } from '../../logging/view_provider';
import { Ffx, FuchsiaDevice } from '../../ffx';

suite('Logging view provider tests', function () {
  const sandbox = createSandbox();
  let ffx = createStubInstance(Ffx);
  let uri = vscode.Uri.file('/fake/file');
  let provider = new LoggingViewProvider(uri, ffx);

  this.beforeEach(() => {
    sandbox.spy(vscode.commands);
    provider = new LoggingViewProvider(uri, ffx);
  });

  this.afterEach(function () {
    sandbox.restore();
  });

  test('Verify the view is toggled when focusing and no previous view', () => {
    provider.focusView(undefined);

    // @ts-ignore: calledOnce comes from sinon
    assert.ok(vscode.commands.executeCommand.calledOnce);
    // @ts-ignore: getCall comes from sinon
    assert.strictEqual(vscode.commands.executeCommand.getCall(0).args[0], TOGGLE_LOG_VIEW_COMMAND);
  });

  test('Verify the current device is changed and the view is toggled when no previous view', () => {
    assert.strictEqual(provider.currentTargetDevice, undefined);
    provider.focusView(new FuchsiaDevice({ nodename: 'foo' }));
    assert.strictEqual(provider.currentTargetDevice, 'foo');
    // @ts-ignore: calledOnce comes from sinon
    assert.ok(vscode.commands.executeCommand.calledOnce);
    // @ts-ignore: getCall comes from sinon
    assert.strictEqual(vscode.commands.executeCommand.getCall(0).args[0], TOGGLE_LOG_VIEW_COMMAND);
  });

  test('Verify the view is reset when the device changes and it is visible', () => {
    let view = fakeWebviewView(sandbox, true);
    // @ts-ignore: passing empty objects that we don't need.
    provider.resolveWebviewView(view, {}, {});
    provider.focusView(new FuchsiaDevice({ nodename: 'foo' }));
    // @ts-ignore: calledOnce comes from sinon
    assert.ok(view.webview.postMessage.calledOnce);
    // @ts-ignore: getCall comes from sinon
    assert.deepStrictEqual(view.webview.postMessage.getCall(0).args[0], { type: 'reset' });
    assert.ok(ffx.spawn.calledOnce);
    assert.deepStrictEqual(
      ffx.spawn.getCall(0).args[0],
      ['--target', 'foo', '--machine', 'json', 'log']
    );
  });

  test('Verify the view is showed when the device changes and it is not visible', () => {
    let view = fakeWebviewView(sandbox, false);
    // @ts-ignore: passing empty objects that we don't need.
    provider.resolveWebviewView(view, {}, {});
    provider.focusView(new FuchsiaDevice({ nodename: 'foo' }));
    // @ts-ignore: calledOnce comes from sinon
    assert.ok(view.show.calledOnce);
  });
});

function fakeWebviewView(
  sandbox: SinonSandbox, visible: boolean
): vscode.WebviewView {
  let webview = createStubInstance(FakeWebview);
  webview.onDidReceiveMessage = sandbox.stub();
  webview.asWebviewUri.returns(vscode.Uri.file('/fake/file'));
  sandbox.spy(webview.onDidReceiveMessage);

  let view = <vscode.WebviewView>{ visible };
  // @ts-ignore: spy this method.
  view.onDidChangeVisibility = sandbox.spy();
  view.show = sandbox.spy();
  // @ts-ignore: readonly, but we fake it.
  view.webview = webview;
  return view;
}

class FakeWebview implements vscode.Webview {
  options: vscode.WebviewOptions = <vscode.WebviewOptions>{};
  html: string = '';
  onDidReceiveMessage: vscode.Event<any> = <vscode.Event<any>>{};
  postMessage(message: any): Thenable<boolean> {
    throw new Error('Method not implemented.');
  }
  asWebviewUri(localResource: vscode.Uri): vscode.Uri {
    throw new Error('Method not implemented.');
  }
  cspSource: string = '';
}
