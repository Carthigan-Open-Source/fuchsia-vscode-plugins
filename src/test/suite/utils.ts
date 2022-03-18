// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import * as child_process from 'child_process';
import { EventEmitter } from 'events';
import { SinonSandbox, SinonStub } from 'sinon';
import { Readable } from 'stream';

/// Class which creates a stubbed out child_process.spawn.
export class StubbedSpawn {
  public spawnEvent: child_process.ChildProcess = new EventEmitter() as child_process.ChildProcess;
  public spawnStubInfo: SinonStub<[command: string, args: readonly string[],
    options: child_process.SpawnOptions], child_process.ChildProcess>;

  constructor(sandbox: SinonSandbox) {
    this.spawnEvent.stdout = new EventEmitter() as Readable;
    this.spawnEvent.stderr = new EventEmitter() as Readable;
    this.spawnStubInfo = sandbox.stub(child_process, 'spawn').returns(this.spawnEvent);
  }

  get stdout(): EventEmitter {
    return this.spawnEvent.stdout!;
  }
}
