// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { FfxEventData, LogData, LogPayload } from './log_data';
import * as constant from './constants';

/**
 * Formats a log data structure as text.
 *
 * @param logData the data that will be formatted as text
 * @param symbolizedMessage the symbolized message that should be used as the message when
 *        available.
 * @returns the formatted log data as a string
 */
export function formatLogText(logData: LogData, symbolizedMessage: string | undefined) : string {
  const metadata = logData.metadata;
  const ts = formatTargetMonotonic(metadata.timestamp);
  const severity = metadata.severity.toUpperCase();
  const pid = metadata.pid ?? '';
  const tid = metadata.tid ?? '';
  const tags = (metadata.tags ?? []).join(',');
  const moniker = logData.moniker;
  const msg = symbolizedMessage ?? formatLogPayload(logData['payload']!);
  return `[${ts}][${pid}][${tid}][${moniker}][${tags}][${severity}] ${msg}`;
}

/**
 * Formats an ffx event log as text.
 *
 * @param event the ffx event data to format
 * @param timestamp the time when that event happened
 * @param hasPreviousLog whether there was a previous log in the stream when this message appeared.
 *        This is used to add additional explanation about potential missed logs.
 * @returns
 */
export function formatFfxEvent(
  event: FfxEventData, timestamp: number, hasPreviousLog: boolean
) : string {
  const msg = messageForEvent(event, hasPreviousLog);
  const ts = formatFfxLocalTimestamp(timestamp);
  return `[${ts}][${constant.FFX_MONIKER}] ${msg}`;
}

/**
 * Returns the log for a log that ffx returned as "malformed".
 * @param text the malformed log data.
 * @returns the text that will be displayed.
 */
export function formatMalformedLog(text: string) : string {
  return `Malformed target log: ${text}`;
}

/**
 * Returns the message to display to the user for a ffx event log.
 *
 * @param event the ffx event data.
 * @param hasPreviousLog whether there was a previous log in the stream when this message appeared.
 *        This is used to add additional explanation about potential missed logs.
 * @returns the text to use as the message for this log.
 */
function messageForEvent(event: FfxEventData, hasPreviousLog: boolean) {
  switch (event) {
    case 'TargetDisconnected':
      return 'Logger lost connection to target. Retrying...';
    case 'LoggingStarted':
      let result = 'Logger started.';
      if (hasPreviousLog) {
        result += ' Logs before this may have been dropped if they were not cached on the ' +
            'target. There may be a brief delay while we catch up...';
      }
      return result;
  }
}

/**
 * Formats a target timestamp as a time that is readable.
 * @param ts the timestamp
 * @returns the formatted time.
 */
function formatTargetMonotonic(ts: number) : string {
  const seconds = ts / constant.NANOS_IN_SECOND;
  return seconds.toFixed(2).padStart(9, '0');
}

/**
 * Formats the payload of a log to present as the message.
 *
 * @param logPayload the payload in the log data that will be formatted.
 * @returns the formatted payload.
 */
function formatLogPayload(logPayload: LogPayload) {
  let result = '';
  const root = logPayload.root;
  if (root.message) {
    result += root.message.value;
  }
  if (root.keys) {
    result += Object.entries(root.keys).map(([k, v]) => `${k}=${v}`).join(' ');
  }
  if (root.printf) {
    const args = root.printf.args.join(', ');
    result += `${root.printf.format} args=[${args}]`;
  }
  return result;
}

/**
 * Formats the timestamp of a ffx event to display to the user.
 *
 * @param timestamp the local ffx (host) timestamp.
 * @returns the timestamp formatted in a human readable way.
 */
function formatFfxLocalTimestamp(timestamp: number) {
  const date = new Date(timestamp/1000000);
  return date.toISOString().replace('T', ' ').replace('Z', '');
}
