// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as vscode from 'vscode';
import { expect } from 'chai';
import { describe, it, before, after, beforeEach, afterEach } from 'mocha';

import * as logger from '../../logger';
import * as flags from '../../feature-flags';
import { anEventOf } from './utils';

describe('feature flags', function () {
  let pluginVersion = '1.2.3';
  beforeEach(function() {
    flags.activate(pluginVersion);
  });
  afterEach(function() {
    flags.deactivate();
  });

  before(function () {
    const log = vscode.window.createOutputChannel('feature-flags.test');
    logger.initLogger(log);
  });

  describe('when fuchsia.featurePreview is set to auto', function () {
    before(async function() {
      await vscode.workspace.getConfiguration('fuchsia').update('featurePreview', 'auto');
    });

    describe('on an even (Y) release', function() {
      before(function() {
        pluginVersion = '1.2.3';
      });
      it('it should enable stable features', function () {
        expect(flags.enabled('stableFeature')).to.be.true;
      });
      it('should disable nightly features', function () {
        expect(flags.enabled('nightlyOnlyFeature')).to.be.false;
      });
      it('should disable always-off features', function () {
        expect(flags.enabled('offFeature')).to.be.false;
      });
    });

    describe('on an odd (nightly) release', function() {
      before(function() {
        pluginVersion = '1.3.2022080100';
      });
      it('it should enable nightly features', function () {
        expect(flags.enabled('nightlyOnlyFeature')).to.be.true;
      });
      it('should enable stable features', function () {
        expect(flags.enabled('stableFeature')).to.be.true;
      });
      it('should disable always-off features', function () {
        expect(flags.enabled('offFeature')).to.be.false;
      });
    });
  });

  describe('when fuchsia.featurePreview is set to stable on a nightly release', function() {
    before(async function() {
      pluginVersion = '1.3.2022080100';
      await vscode.workspace.getConfiguration('fuchsia').update('featurePreview', 'stable');
    });
    it('it should enable stable features', function () {
      expect(flags.enabled('stableFeature')).to.be.true;
    });
    it('should disable nightly features', function () {
      expect(flags.enabled('nightlyOnlyFeature')).to.be.false;
    });
    it('should disable always-off features', function () {
      expect(flags.enabled('offFeature')).to.be.false;
    });
  });

  describe('when fuchsia.featurePreview is set to nightly on a stable release', function() {
    before(async function() {
      pluginVersion = '1.2.3';
      await vscode.workspace.getConfiguration('fuchsia').update('featurePreview', 'nightly');
    });
    it('it should enable nightly features', function () {
      expect(flags.enabled('nightlyOnlyFeature')).to.be.true;
    });
    it('should enable stable features', function () {
      expect(flags.enabled('stableFeature')).to.be.true;
    });
    it('should disable always-off features', function () {
      expect(flags.enabled('offFeature')).to.be.false;
    });
  });

  describe('regardless of stability', function() {
    before(async function() {
      await vscode.workspace.getConfiguration('fuchsia').update('featurePreview', 'stable');
    });

    it('should disable features manually flagged as off', async function() {
      await vscode.workspace.getConfiguration('fuchsia.features').update('stableFeature', 'disabled');
      expect(flags.enabled('stableFeature')).to.be.false;
    });

    it('should enable features manually flagged as on', async function() {
      await vscode.workspace.getConfiguration('fuchsia.features').update('offFeature', 'enabled');
      expect(flags.enabled('offFeature')).to.be.true;
    });
  });

  // NB(sollyross): we don't need to await some of the updates below since we're already
  // waiting for the after-effects of the changes.  This should speed up the tests a bit.

  describe('when a feature flag is changed', function () {
    before(async function() {
      // ensure we have a known value
      await vscode.workspace.getConfiguration('fuchsia.features').update('changedFeature', undefined);
    });

    it('should raise an event affecting the given flag', async function () {
      const evtFuture = anEventOf(flags.onDidChangeFeatureFlag);
      void vscode.workspace.getConfiguration('fuchsia.features').update('changedFeature', 'enabled');
      const evt = await evtFuture;

      expect(evt).to.exist;
      expect(evt.affectsFlag('changedFeature')).to.be.true;
      expect(evt.affectsFlag('stableFeature')).to.be.false;
    });
  });

  describe('when an unrelated config is changed', function() {
    let changedEvt: flags.FeatureFlagChangeEvent | undefined = undefined;
    let disp: vscode.Disposable;

    before(function() {
      disp = flags.onDidChangeFeatureFlag((evt) => changedEvt = evt);
    });
    after(function() {
      // unregister our event handler
      disp.dispose();
    });
    it('should *not* throw an event when unrelated config is changed', async function() {
      await vscode.workspace.getConfiguration('fuchsia').update('zxdb.timeout', 30001);
      // sleep a bit, and we shouldn't resolve in the mean time
      await new Promise((resolve) => { setTimeout(resolve, 10 /* 10ms */); });
      expect(changedEvt).not.to.exist;
    });
  });

  describe('when fuchsia.featurePreview is changed', function() {
    before(async function() {
      pluginVersion = '1.2.3'; // intentionally stable so that nightlyFeature would be changed
      // ensure we have a known value
      await vscode.workspace.getConfiguration('fuchsia').update('featurePreview', undefined);
    });

    it('should throw a feature-flag-changed event when stability is changed, affecting *at least* any "changed" flags', async function() {
      const evtFuture = anEventOf(flags.onDidChangeFeatureFlag);
      void vscode.workspace.getConfiguration('fuchsia').update('featurePreview', 'nightly');
      const evt = await evtFuture;

      expect(evt).to.exist;
      expect(evt.affectsFlag('nightlyFeature')).to.be.true;
    });
  });
});
