// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// See:  https://www.npmjs.com/package/jsdom-global#es2015
import 'jsdom-global/register';

import { describe, it, before, beforeEach } from 'mocha';
import { State } from '../src/state';
import { FakeWebviewAPi } from './util';
import { LoggingView } from '../components/view';
import { JSDOM } from 'jsdom';
import * as chaiDom from 'chai-dom';
import * as chai from 'chai';

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LoggingView', () => {
  let root: HTMLElement;
  let state: State;

  beforeEach(() => {
    global.document = new JSDOM('<html><body></body></html>').window.document;
    Object.defineProperty(global.window, 'scrollTo', {
      value: (x: number, y: number) => { },
      writable: true
    });
    root = document.createElement('div');
    document.body.appendChild(root);
    state = new State(new FakeWebviewAPi());
  });

  describe('#constructor', () => {
    it('crates view with a log list and a control', () => {
      new LoggingView(state, root);
      root.children.length.should.equal(2);
      root.children[0].id.should.equal('log-control');
      root.children[1].id.should.equal('log-list');
    });
  });
});
