// Copyright 2025 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

// This file defines a few GA4 events, as described in
// https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference?client_type=gtag#payload_post_body
// GA4 events are different from VS Code events, which are defined in vscode_events.ts.

// Exception: valid use of snake_case for property name to match the json field name
/* eslint-disable @typescript-eslint/naming-convention */

import { createEvent, Event } from './ga4';


/**
 * Create a `command_execution` event.
 * @param command - the command being executed
 */
export function createCommandExecutionEvent(
  command: string): Event {
  return createEvent('command_execution', { command: command });
}
