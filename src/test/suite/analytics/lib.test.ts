// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as assert from 'assert';
import { describe, it } from 'mocha';

import * as analytics from '../../../analytics/lib';

// Importing classes with PascalCase for testing
// eslint-disable-next-line @typescript-eslint/naming-convention
const { EventData, TimingData, ExceptionData, GeneralParametersData } = analytics.TEST_ONLY;

describe('Analytics lib', function () {
  describe('EventData', function () {
    describe('#constructor', function () {
      it('converts Event parameters from descriptive names to shortened version', function () {
        const eventMinimal: analytics.Event = { category: 'ffx-invocation', action: 'test-action' };
        const eventFull: analytics.Event =
          { category: 'ffx-invocation', action: 'test-action', label: 'test-label', value: 8 };

        assert.deepStrictEqual(
          { ...new EventData(eventMinimal) },
          { t: 'event', ec: 'ffx-invocation', ea: 'test-action' });
        assert.deepStrictEqual(
          { ...new EventData(eventFull) },
          { t: 'event', ec: 'ffx-invocation', ea: 'test-action', el: 'test-label', ev: 8 });
      });
    });
  });

  describe('TimingData', function () {
    describe('#constructor', function () {
      it('converts Timing parameters from descriptive names to shortened version', function () {
        const timingMinimal:
          analytics.Timing = { category: 'ffx-invocation', variable: 'test-variable', time: 314 };
        const timingFull: analytics.Timing = {
          category: 'ffx-invocation',
          variable: 'test-variable',
          time: 159,
          label: 'test-label',
          pageLoadTime: 265,
          dnsTime: 358,
          pageDownloadTime: 979,
          redirectResponseTime: 323,
          tcpConnectTime: 846,
          serverResponseTime: 264,
          domInteractiveTime: 338,
          contentLoadTime: 327
        };

        assert.deepStrictEqual(
          { ...new TimingData(timingMinimal) },
          { t: 'timing', utc: 'ffx-invocation', utv: 'test-variable', utt: 314 });
        assert.deepStrictEqual({ ...new TimingData(timingFull) }, {
          t: 'timing',
          utc: 'ffx-invocation',
          utv: 'test-variable',
          utt: 159,
          utl: 'test-label',
          plt: 265,
          dns: 358,
          pdt: 979,
          rrt: 323,
          tcp: 846,
          srt: 264,
          dit: 338,
          clt: 327
        });
      });
    });
  });

  describe('ExceptionData', function () {
    describe('#constructor', function () {
      it('converts Exception parameters from descriptive names to shortened version', function () {
        const exceptionNonFatal:
          analytics.Exception = { description: 'test-description', isFatal: false };
        const exceptionFatal:
          analytics.Exception = { description: 'test-description', isFatal: true };

        assert.deepStrictEqual(
          { ...new ExceptionData(exceptionNonFatal) },
          { t: 'exception', exd: 'test-description', exf: 0 });
        assert.deepStrictEqual(
          { ...new ExceptionData(exceptionFatal) },
          { t: 'exception', exd: 'test-description', exf: 1 });
      });
    });
  });

  describe('GeneralParametersData', function () {
    describe('#constructor', function () {
      it('converts general parameters from descriptive names to shortened version', function () {
        const generalParameters: analytics.GeneralParameters = {
          applicationName: 'test-application',
          applicationVersion: 'test-version'
        };
        const customizedParameters: analytics.GeneralParameters = {
          customDimensions: { 2: 'cd2', 4: 'cd4' },
          customMetrics: { 3: 3, 5: 5 }
        };

        assert.deepStrictEqual(
          { ...new GeneralParametersData(generalParameters) },
          { an: 'test-application', av: 'test-version' });
        assert.deepStrictEqual(
          { ...new GeneralParametersData(customizedParameters) },
          { cd2: 'cd2', cd4: 'cd4', cm3: 3, cm5: 5 });
      });
    });
  });
});
