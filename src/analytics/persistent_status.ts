// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { randomUUID } from 'crypto';
import * as vscode from 'vscode';

import * as MetricProperties from './metric_properties';

const ENABLED_PROPERTY = 'analytics-status';
const UUID_PROPERTY = 'uuid';
const LAUNCHED_PROPERTY = 'vscode-fuchsia-launched';
const INTERNAL_PROPERTY = 'analytics-status-internal';

export const external = {
  /**
   * Enable analytics in persistent state for external user.
   */
  async enable(): Promise<void> {
    await MetricProperties.setBoolean(ENABLED_PROPERTY, true);
    await MetricProperties.set(UUID_PROPERTY, randomUUID());
  },

  /**
   * Disable analytics in persistent state for external user.
   */
  async disable(): Promise<void> {
    await MetricProperties.setBoolean(ENABLED_PROPERTY, false);
    await MetricProperties.deleteProperty(UUID_PROPERTY);
  },

  /**
   * Returns true if analytics' persistent state is enabled for external user.
   */
  async isEnabled(): Promise<boolean> {
    // Treat undefined as false
    return (await MetricProperties.getBoolean(ENABLED_PROPERTY)) === true;
  },

  /**
   * Returns true if the extension the first launch of the first Fuchsia tool,
   * i.e. the extension is launched before other Fuchsia tools such as fx, ffx.
   */
  async isFirstLaunchOfFirstTool(): Promise<boolean> {
    return !(await MetricProperties.exists(ENABLED_PROPERTY));
  },

  /**
   * Mark that the extension has been haunched
   */
  async markAsDirectlyLaunched() {
    await MetricProperties.set(LAUNCHED_PROPERTY, '');
  },

  /**
   * Returns true when the extension is lauched for the first time
   */
  async isFirstDirectLaunch(): Promise<boolean> {
    return !(await MetricProperties.exists(LAUNCHED_PROPERTY));
  },
};

export const internal = {
  /**
   * Returns the opt-in level of enhanced analytics.
   */
  async getOptInLevel(): Promise<number> {
    const levelStr = await MetricProperties.get(INTERNAL_PROPERTY);
    if (levelStr === undefined) {
      if (await external.isEnabled()) {
        return 1;
      } else {
        return 0;
      }
    }

    const level = parseInt(levelStr);
    if (level >= 0 && level <= 2) {
      return level;
    }

    return 0;
  },

  /**
   * Returns true if the user is new
   */
  async isNewUser(): Promise<boolean> {
    return (! await MetricProperties.exists(ENABLED_PROPERTY)) &&
      (! await MetricProperties.exists(INTERNAL_PROPERTY));
  },

  /**
   * Returns true if the user has enabled external analytics but haven't opt-in/out for internal analytics
   */
  async isExistingUnmigratedOptedInUser(): Promise<boolean> {
    return (! await MetricProperties.exists(INTERNAL_PROPERTY)) && await external.isEnabled();
  },

  /**
   * Returns true if the user has disabled external analytics but haven't opt-in/out for internal analytics
   */
  async isExistingUnmigratedOptedOutUser(): Promise<boolean> {
    return (! await MetricProperties.exists(INTERNAL_PROPERTY)) && (! await external.isEnabled());
  },

  /**
   * Opt out internal analytics
   */
  async optOut(): Promise<void> {
    await MetricProperties.set(INTERNAL_PROPERTY, '0');
  },
};

/**
 * Returns the user's UUID if it exists. Otherwise returns undefined.
 */
export async function getUuid(): Promise<string | undefined> {
  return await MetricProperties.get(UUID_PROPERTY);
}

export class EnabledPropertyWatcher {
  private readonly watcher: vscode.FileSystemWatcher;

  constructor() {
    const pattern =
      new vscode.RelativePattern(MetricProperties.getMetricDirectory(), ENABLED_PROPERTY);
    this.watcher = vscode.workspace.createFileSystemWatcher(pattern);
  }

  onDidChange(listener: (e: vscode.Uri) => void) {
    return this.watcher.onDidChange(listener);
  }

  dispose() {
    this.watcher.dispose();
  }
}

export class InternalPropertyWatcher {
  private readonly watcher: vscode.FileSystemWatcher;

  constructor() {
    const pattern =
      new vscode.RelativePattern(MetricProperties.getMetricDirectory(), INTERNAL_PROPERTY);
    this.watcher = vscode.workspace.createFileSystemWatcher(pattern);
  }

  onDidChange(listener: (e: vscode.Uri) => void) {
    return this.watcher.onDidChange(listener);
  }

  dispose() {
    this.watcher.dispose();
  }
}
