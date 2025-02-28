// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// Manages opt-in/out states

import * as vscode from 'vscode';

import * as persistent_status from './persistent_status';
import { AnalyticsInfo } from './info';


/* eslint-disable @typescript-eslint/naming-convention */
/**
 * Specifies whether/how to send analytics when the extension is running
 * in development mode or test mode.
 */
enum AnalyticsModeInDevOrTest {
  NO_SEND,  // this should be the default behavior
  // The following two modes are for development/debugging of the analytics library itself
  DEBUG,  // send analytics to debug endpoint (non-logging) for validation
  SEND    // send analytics directly (recommended to be used with a test GA account/property)
}
/* eslint-enable @typescript-eslint/naming-convention */

const ANALYTICS_MODE_IN_DEV_OR_TEST: AnalyticsModeInDevOrTest = AnalyticsModeInDevOrTest.NO_SEND;


export class AnalyticsState {
  private static instanceInternal: AnalyticsState;

  private optInLevelInternal = 0;
  private debugLevelInternal = 0;
  private disableAnalyticsForSession = false;

  /* Singleton */
  private constructor() { }

  private static get instance() {
    if (!AnalyticsState.instanceInternal) {
      AnalyticsState.instanceInternal = new AnalyticsState();
    }

    return AnalyticsState.instanceInternal;
  }

  /* Exposed states */
  static get optInLevel() {
    return AnalyticsState.instance.optInLevelInternal;
  }

  static get debugLevel() {
    return AnalyticsState.instance.debugLevelInternal;
  }

  static async updateOptInLevel() {
    if (AnalyticsState.instance.disableAnalyticsForSession ||
      (!vscode.env.isTelemetryEnabled) ||
      AnalyticsInfo.uuid === undefined ||
      (!AnalyticsInfo.isRunInProductionMode &&
        ANALYTICS_MODE_IN_DEV_OR_TEST === AnalyticsModeInDevOrTest.NO_SEND)) {
      AnalyticsState.instance.optInLevelInternal = 0;
      return;
    }

    // Otherwise, read from the persistent state
    if (AnalyticsInfo.isInternalUser) {
      AnalyticsState.instance.optInLevelInternal = await persistent_status.internal.getOptInLevel();
    } else {
      AnalyticsState.instance.optInLevelInternal =
        await persistent_status.external.isEnabled() ? 1 : 0;
    }
  }

  static initDebugLevel() {
    if (ANALYTICS_MODE_IN_DEV_OR_TEST ===
      AnalyticsModeInDevOrTest.DEBUG && (!AnalyticsInfo.isRunInProductionMode)) {
      AnalyticsState.instance.debugLevelInternal = 1;
    } else {
      AnalyticsState.instance.debugLevelInternal = 0;
    }
  }

  static disableForSession() {
    AnalyticsState.instance.disableAnalyticsForSession = true;
  }
}
