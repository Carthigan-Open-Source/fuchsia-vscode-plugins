// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import { FfxEventData, LogData, LogPayload } from './log_data';
import * as constant from './constants';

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

export function formatFfxEvent(
  event: FfxEventData, timestamp: number, hasPreviousLog: boolean
) : string {
  const msg = messageForEvent(event, hasPreviousLog);
  const ts = formatFfxLocalTimestamp(timestamp);
  return `[${ts}][${constant.FFX_MONIKER}] ${msg}`;
}

export function formatMalformedLog(text: string) : string {
  return `Malformed target log: ${text}`;
}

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

function formatTargetMonotonic(ts: number) : string {
  const seconds = ts / constant.NANOS_IN_SECOND;
  return seconds.toFixed(2).padStart(9, '0');
}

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

function formatFfxLocalTimestamp(timestamp: number) {
  const date = new Date(timestamp/1000000);
  return date.toISOString().replace('T', ' ').replace('Z', '');
}
