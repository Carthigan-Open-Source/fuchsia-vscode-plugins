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
import chaiDom from 'chai-dom'; // not esm
import chai from 'chai'; // not esm

before(function () {
  chai.should();
  chai.use(chaiDom);
});

describe('LoggingView', () => {
  let root: HTMLElement;
  let state: State;

  beforeEach(() => {
    global.document = new JSDOM('<html><body></body></html>').window.document;
    root = document.createElement('div');
    document.body.appendChild(root);
    state = new State(new FakeWebviewAPi());
  });

  describe('#constructor', () => {
    it('crates view with a log list container and a log action container', () => {
      new LoggingView(state, root);
      root.children.length.should.equal(2);
      root.children[0].id.should.equal('log-action-container');
      root.children[1].id.should.equal('log-list-container');
    });

    it('crates log action container with a log control and log view actions', () => {
      new LoggingView(state, root);
      const container = root.children[0];
      container.children.length.should.equal(2);
      container.children[0].id.should.equal('log-control');
      container.children[1].id.should.equal('log-view-actions');
    });

    it('crates log list container with log list', () => {
      new LoggingView(state, root);
      const container = root.children[1];
      container.children.length.should.equal(1);
      container.children[0].id.should.equal('log-list');
    });
  });
});
