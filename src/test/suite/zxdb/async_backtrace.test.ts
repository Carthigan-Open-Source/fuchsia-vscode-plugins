// Copyright 2026 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import assert from 'assert';
import { describe, it, beforeEach } from 'mocha';
import * as vscode from 'vscode';

import {
  AsyncBacktrace,
  AsyncBacktraceProvider,
  type AsyncBacktraceUpdateData,
  AsyncTask,
  type AsyncTaskNodeData,
  kMaxLabelLength,
} from '../../../zxdb/async_backtrace';

describe('AsyncTask', function () {
  describe('#constructor', function () {
    it('should create a childless AsyncTask with all fields provided', function () {
      const taskData: AsyncTaskNodeData = {
        id: '1',
        name: 'testTask',
        file: 'test.ts',
        line: 10,
        children: [],
      };
      const result = new AsyncTask(taskData, 'thread-foo', 0);
      assert.strictEqual(result.viewId, 'thread-foo::1');
      assert.strictEqual(result.name, 'testTask');
      assert.strictEqual(result.file, 'test.ts');
      assert.strictEqual(result.line, 10);
      assert.deepStrictEqual(result.children, []);
    });

    it('should create a nested AsyncTask with a root view id', function () {
      const taskData: AsyncTaskNodeData = {
        id: '1',
        name: 'task1',
        file: 'file1.ts',
        line: 10,
        children: [{
          id: '2',
          name: 'task2',
          file: 'file2.ts',
          line: 20,
          children: [
            {
              id: '3',
              name: 'task3',
              file: 'file3.ts',
              line: 30,
              children: [],
            },
            {
              id: '4',
              name: 'task4',
              file: 'file4.ts',
              line: 40,
              children: [],
            },
          ],
        }],
      };
      const result = new AsyncTask(taskData, 'root', 0);
      assert.strictEqual(result.viewId, 'root::1');
      assert.strictEqual(result.children.length, 1);

      const child1 = result.children[0];
      assert.strictEqual(child1.viewId, 'root::1::2');
      assert.strictEqual(child1.children.length, 2);

      const child2 = child1.children[0];
      assert.strictEqual(child2.viewId, 'root::1::2::3');
      assert.strictEqual(child2.children.length, 0);

      const child3 = child1.children[1];
      assert.strictEqual(child3.viewId, 'root::1::2::4');
      assert.strictEqual(child3.children.length, 0);
    });

    it(
      'should create a nested AsyncTask without an id using name, file and index for viewId',
      function () {
        const taskData: AsyncTaskNodeData = {
          name: 'task1',
          file: 'file1.ts',
          line: 10,
          children: [{
            name: 'task2',
            file: 'file2.ts',
            line: 20,
            children: [],
          }],
        };
        const result = new AsyncTask(taskData, 'root', 123);
        assert.strictEqual(result.viewId, 'root::task1::file1.ts::123');
        assert.strictEqual(result.children.length, 1);

        const child = result.children[0];
        assert.strictEqual(child.viewId, 'root::task1::file1.ts::123::task2::file2.ts::0');
      },
    );

    it('should create a nested AsyncTasks without ids, files, or lines', function () {
      const taskData: AsyncTaskNodeData = {
        name: 'task1',
        children: [
          { name: 'task2', children: [] },
          { name: 'task3', children: [] },
        ],
      };
      const result = new AsyncTask(taskData, 'root', 321);
      assert.strictEqual(result.viewId, 'root::task1::::321');
      assert.strictEqual(result.children.length, 2);

      const child1 = result.children[0];
      assert.strictEqual(child1.viewId, 'root::task1::::321::task2::::0');

      const child2 = result.children[1];
      assert.strictEqual(child2.viewId, 'root::task1::::321::task3::::1');
    });
  });
});

describe('AsyncBacktrace', function () {
  describe('#constructor', function () {
    it('should create AsyncBacktrace with no tasks', function () {
      const data: AsyncBacktraceUpdateData = {
        id: 1,
        name: 'foo-thread',
        tasks: [],
      };
      const result = new AsyncBacktrace(data, 'session-1');
      assert.strictEqual(result.viewId, 'session-1::thread-1');
      assert.strictEqual(result.koid, 1);
      assert.strictEqual(result.name, 'foo-thread');
      assert.deepStrictEqual(result.children, []);
      assert.strictEqual(result.threadExists, true);
    });

    it('should create AsyncBacktrace with tasks', function () {
      const data: AsyncBacktraceUpdateData = {
        id: 1,
        name: 'foo-thread',
        tasks: [
          { id: '1', name: 'task1', file: 'file1.ts', line: 10, children: [] },
          { id: '2', name: 'task2', file: 'file2.ts', line: 20, children: [] },
        ],
      };
      const result = new AsyncBacktrace(data, 'session-1');
      assert.strictEqual(result.viewId, 'session-1::thread-1');
      assert.strictEqual(result.koid, 1);
      assert.strictEqual(result.children.length, 2);
      assert.strictEqual(result.threadExists, true);

      const task1 = result.children[0];
      assert.strictEqual(task1.viewId, 'session-1::thread-1::1');

      const task2 = result.children[1];
      assert.strictEqual(task2.viewId, 'session-1::thread-1::2');
    });

    it('should create AsyncBacktrace with threadExists false when tasks is undefined', function () {
      const data: AsyncBacktraceUpdateData = {
        id: 1,
        name: 'foo-thread',
      };
      const result = new AsyncBacktrace(data, 'session-1');
      assert.strictEqual(result.viewId, 'session-1::thread-1');
      assert.strictEqual(result.koid, 1);
      assert.strictEqual(result.name, 'foo-thread');
      assert.deepStrictEqual(result.children, []);
      assert.strictEqual(result.threadExists, false);
    });
  });
});

describe('AsyncBacktraceProvider', function () {
  let provider: AsyncBacktraceProvider;

  // Create the following thread/task structure:
  // `provider#asyncBacktraces`
  // ├─ thread-1 (session-1, foo1)
  // │  └─ task-a1
  // │     └─ task-b1
  // ├─ thread-1 (session-2, foo2)
  // │  └─ task-a2
  // │     └─ task-b2
  // ├─ thread-2 (session-1, bar)
  // │  └─ task-long
  // └─ thread-3 (session-1, baz)
  let threadFoo1: AsyncBacktrace;
  let threadFoo2: AsyncBacktrace;
  let threadBar: AsyncBacktrace;
  let threadBaz: AsyncBacktrace;
  let taskA1: AsyncTask;
  let taskB1: AsyncTask;
  let taskA2: AsyncTask;
  let taskLong: AsyncTask;

  const longName = 'a' + 'b'.repeat(kMaxLabelLength) + 'c';

  beforeEach(function () {
    provider = new AsyncBacktraceProvider('/some/workspace/');

    // Setup data
    threadFoo1 = new AsyncBacktrace({
      id: 1,
      name: 'foo1',
      tasks: [
        {
          id: 'a1',
          name: 'task-a1',
          file: '/path/to/a1.ts',
          line: 10,
          children: [
            {
              id: 'b1',
              name: 'task-b1',
              file: '/path/to/b1.ts',
              line: 20,
              children: [],
            },
          ],
        },
      ],
    }, 'session-1');

    threadFoo2 = new AsyncBacktrace({
      id: 1, // Same koid, different session
      name: 'foo2',
      tasks: [
        {
          id: 'a2',
          name: 'task-a2',
          file: '/path/to/a2.ts',
          line: 11,
          children: [
            {
              id: 'b2',
              name: 'task-b2',
              file: '/path/to/b2.ts',
              line: 21,
              children: [],
            },
          ],
        },
      ],
    }, 'session-2');

    threadBar = new AsyncBacktrace({
      id: 2,
      name: 'bar',
      tasks: [
        {
          id: 'long',
          name: longName,
          file: 'relative/path/to/long.ts',
          line: 12,
          children: [],
        },
      ],
    }, 'session-1');

    threadBaz = new AsyncBacktrace({
      id: 3,
      name: 'baz',
      tasks: [],
    }, 'session-1');

    taskA1 = threadFoo1.children[0];
    taskB1 = taskA1.children[0];
    taskA2 = threadFoo2.children[0];
    taskLong = threadBar.children[0];

    provider.updateAsyncBacktrace(threadFoo1);
    provider.updateAsyncBacktrace(threadFoo2);
    provider.updateAsyncBacktrace(threadBar);
    provider.updateAsyncBacktrace(threadBaz);
  });

  describe('#getTreeItem', function () {
    it('should validate basic properties of threads', function () {
      const itemFoo1 = provider.getTreeItem(threadFoo1);
      assert.strictEqual(itemFoo1.label, 'foo1');
      assert.strictEqual(itemFoo1.tooltip, 'foo1 (session-1)');
      assert.strictEqual(itemFoo1.id, 'session-1::thread-1');
      assert.strictEqual(itemFoo1.description, 'koid:1');
      assert.strictEqual(itemFoo1.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      const itemFoo2 = provider.getTreeItem(threadFoo2);
      assert.strictEqual(itemFoo2.label, 'foo2');
      assert.strictEqual(itemFoo2.tooltip, 'foo2 (session-2)');
      assert.strictEqual(itemFoo2.id, 'session-2::thread-1');
      assert.strictEqual(itemFoo2.description, 'koid:1');
      assert.strictEqual(itemFoo2.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      const itemBar = provider.getTreeItem(threadBar);
      assert.strictEqual(itemBar.label, 'bar');
      assert.strictEqual(itemBar.tooltip, 'bar (session-1)');
      assert.strictEqual(itemBar.id, 'session-1::thread-2');
      assert.strictEqual(itemBar.description, 'koid:2');
      assert.strictEqual(itemBar.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      const itemBaz = provider.getTreeItem(threadBaz);
      assert.strictEqual(itemBaz.label, 'baz');
      assert.strictEqual(itemBaz.tooltip, 'baz (session-1)');
      assert.strictEqual(itemBaz.id, 'session-1::thread-3');
      assert.strictEqual(itemBaz.description, 'koid:3');
      assert.strictEqual(itemBaz.collapsibleState, vscode.TreeItemCollapsibleState.None);
    });

    it('should validate basic properties of tasks', function () {
      const itemA = provider.getTreeItem(taskA1);
      assert.strictEqual(itemA.label, 'task-a1');
      assert.strictEqual(itemA.tooltip, 'task-a1');
      assert.strictEqual(itemA.id, 'session-1::thread-1::a1');
      assert.strictEqual(itemA.description, 'a1.ts:10');
      assert.strictEqual(itemA.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      const itemB = provider.getTreeItem(taskB1);
      assert.strictEqual(itemB.label, 'task-b1');
      assert.strictEqual(itemB.tooltip, 'task-b1');
      assert.strictEqual(itemB.id, 'session-1::thread-1::a1::b1');
      assert.strictEqual(itemB.description, 'b1.ts:20');
      assert.strictEqual(itemB.collapsibleState, vscode.TreeItemCollapsibleState.None);
    });

    it('should truncate prefix for long task names', function () {
      const item = provider.getTreeItem(taskLong);
      assert.strictEqual(item.label, '…' + 'b'.repeat(kMaxLabelLength - 2) + 'c');
      assert.strictEqual(item.tooltip, longName);
    });

    it('should jump to definition with an absolute path', function () {
      const item = provider.getTreeItem(taskA1);
      assert.ok(item.command);
      const cmd = item.command;
      assert.strictEqual(cmd.command, 'vscode.open');
      assert.ok(cmd.arguments);
      assert.strictEqual(cmd.arguments.length, 2);
      const expectedPath = vscode.Uri.file('/path/to/a1.ts').fsPath;
      assert.strictEqual((cmd.arguments[0] as vscode.Uri).fsPath, expectedPath);
      assert.deepStrictEqual(cmd.arguments[1], {
        selection: new vscode.Range(9, 0, 9, 0),
      });
    });

    it('should jump to definition with a relative path', function () {
      const item = provider.getTreeItem(taskLong);
      assert.ok(item.command);
      const cmd = item.command;
      assert.strictEqual(cmd.command, 'vscode.open');
      assert.ok(cmd.arguments);
      assert.strictEqual(cmd.arguments.length, 2);
      const expectedPath = vscode.Uri.file('/some/workspace/relative/path/to/long.ts').fsPath;
      assert.strictEqual((cmd.arguments[0] as vscode.Uri).fsPath, expectedPath);
      assert.deepStrictEqual(cmd.arguments[1], {
        selection: new vscode.Range(11, 0, 11, 0),
      });
    });
  });

  describe('#getChildren', function () {
    it('should return all threads when element is undefined', function () {
      const children = provider.getChildren();
      assert.deepStrictEqual(children, [threadFoo1, threadFoo2, threadBar, threadBaz]);
    });

    it('should return children of a thread with tasks', function () {
      const children = provider.getChildren(threadFoo1) as unknown[];
      assert.deepStrictEqual(children, [taskA1]);
    });

    it('should return children of a task with subtasks', function () {
      const children = provider.getChildren(taskA1) as unknown[];
      assert.deepStrictEqual(children, [taskB1]);
    });

    it('should return empty array for thread without tasks', function () {
      const children = provider.getChildren(threadBaz) as unknown[];
      assert.deepStrictEqual(children, []);
    });

    it('should return empty array for task without subtasks', function () {
      const children = provider.getChildren(taskB1) as unknown[];
      assert.deepStrictEqual(children, []);
    });
  });

  describe('#updateAsyncBacktrace', function () {
    it('should throw error when threadExists is false', function () {
      // tasks is undefined
      const threadMissing = new AsyncBacktrace({ id: 4, name: 'missing' }, 'a-session');
      assert.throws(() => {
        provider.updateAsyncBacktrace(threadMissing);
      }, /AsyncBacktrace.threadExists must be true/);
    });

    it('should update existing thread and fire event', function () {
      let eventsFired = 0;
      provider.onDidChangeTreeData(() => {
        eventsFired++;
      });

      const updatedThread = new AsyncBacktrace({
        id: 1,
        name: 'foo1-updated',
        tasks: [],
      }, 'session-1');
      updatedThread.children.push(taskB1);
      provider.updateAsyncBacktrace(updatedThread);

      assert.strictEqual(eventsFired, 1);
      const children = provider.getChildren() as AsyncBacktrace[];
      const updated = children.find(t => t.sessionId === 'session-1' && t.koid === 1);
      assert.ok(updated);
      assert.strictEqual(updated.name, 'foo1-updated');
      assert.deepStrictEqual(updated.children, [taskB1]);
    });

    it('should add new thread and fire event', function () {
      let eventsFired = 0;
      provider.onDidChangeTreeData(() => {
        eventsFired++;
      });

      const newThread = new AsyncBacktrace({
        id: 4,
        name: 'new-thread',
        tasks: [],
      }, 'session-1');
      provider.updateAsyncBacktrace(newThread);

      assert.strictEqual(eventsFired, 1);
      const children = provider.getChildren() as AsyncBacktrace[];
      assert.strictEqual(children.length, 5); // 4 from setup + 1 new
      assert.ok(children.find(t => t.sessionId === 'session-1' && t.koid === 4));
    });

    it('should empty tasks of existing thread and fire event', function () {
      let eventsFired = 0;
      provider.onDidChangeTreeData(() => {
        eventsFired++;
      });

      const emptyThread = new AsyncBacktrace({
        id: 1,
        name: 'foo1',
        tasks: [],
      }, 'session-1');
      provider.updateAsyncBacktrace(emptyThread);

      assert.strictEqual(eventsFired, 1);
      const threads = provider.getChildren() as AsyncBacktrace[];
      const updated = threads.find(t => t.sessionId === 'session-1' && t.koid === 1);
      assert.ok(updated);
      assert.deepStrictEqual(updated.children, []);

      const tasks = provider.getChildren(emptyThread) as unknown[];
      assert.deepStrictEqual(tasks, []);
    });

    it('should not overwrite thread with same koid in different session', function () {
      const updatedThreadFoo1 = new AsyncBacktrace({
        id: 1,
        name: 'foo1-updated',
        tasks: [],
      }, 'session-1');
      provider.updateAsyncBacktrace(updatedThreadFoo1);

      const children = provider.getChildren() as AsyncBacktrace[];
      const foo1 = children.find(t => t.sessionId === 'session-1' && t.koid === 1);
      const foo2 = children.find(t => t.sessionId === 'session-2' && t.koid === 1);

      assert.ok(foo1);
      assert.ok(foo2);
      assert.strictEqual(foo1.name, 'foo1-updated');
      assert.strictEqual(foo2.name, 'foo2'); // Verify foo2 was not overwritten
    });
  });

  describe('#removeAsyncBacktrace', function () {
    it('should throw error when threadExists is true', function () {
      assert.throws(() => {
        provider.removeAsyncBacktrace(threadFoo1);
      }, /AsyncBacktrace.threadExists must be false/);
    });

    it('should remove existing thread and fire event', function () {
      let eventsFired = 0;
      provider.onDidChangeTreeData(() => {
        eventsFired++;
      });

      const tombstone = new AsyncBacktrace({ id: 1, name: 'foo1' }, 'session-1'); // tasks is undefined
      provider.removeAsyncBacktrace(tombstone);

      assert.strictEqual(eventsFired, 1);
      const children = provider.getChildren() as AsyncBacktrace[];
      assert.strictEqual(children.length, 3); // 4 from setup - 1 removed
      assert.ok(!children.find(t => t.sessionId === 'session-1' && t.koid === 1));
      // Verify session-2 counterpart still exists
      assert.ok(children.find(t => t.sessionId === 'session-2' && t.koid === 1));
    });
  });

  describe('#updateTreeItemExpanded', function () {
    it('should set collapseState of threads correctly', function () {
      const threadBefore = provider.getTreeItem(threadFoo1);
      assert.strictEqual(threadBefore.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      provider.updateTreeItemExpanded(threadFoo1, true);
      const threadExpanded = provider.getTreeItem(threadFoo1);
      assert.strictEqual(threadExpanded.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);

      provider.updateTreeItemExpanded(threadFoo1, false);
      const threadCollapsed = provider.getTreeItem(threadFoo1);
      assert.strictEqual(
        threadCollapsed.collapsibleState,
        vscode.TreeItemCollapsibleState.Collapsed,
      );
    });

    it('should set collapseState of tasks correctly', function () {
      const taskBefore = provider.getTreeItem(taskA1);
      assert.strictEqual(taskBefore.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      provider.updateTreeItemExpanded(taskA1, true);
      const taskExpanded = provider.getTreeItem(taskA1);
      assert.strictEqual(taskExpanded.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);

      provider.updateTreeItemExpanded(taskA1, false);
      const taskCollapsed = provider.getTreeItem(taskA1);
      assert.strictEqual(taskCollapsed.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);
    });

    it('should preserve expansion after updateAsyncBacktrace', function () {
      provider.updateTreeItemExpanded(taskA1, true);

      // Simulate thread foo1 is resumed.
      const clearThreadFoo = new AsyncBacktrace({ id: 1, name: 'foo1', tasks: [] }, 'session-1');
      provider.updateAsyncBacktrace(clearThreadFoo);

      // Simulate thread foo1 is suspended again.
      provider.updateAsyncBacktrace(threadFoo1);

      const newThread = (provider.getChildren() as AsyncBacktrace[]).find(
        t => t.sessionId === 'session-1' && t.koid === 1,
      )!;
      const newTaskA = newThread.children[0];

      const item = provider.getTreeItem(newTaskA);
      assert.strictEqual(item.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);
    });

    it('should not preserve expansion after removeAsyncBacktrace', function () {
      provider.updateTreeItemExpanded(taskA1, true);

      const tombstone = new AsyncBacktrace({ id: 1, name: 'foo1' }, 'session-1');
      provider.removeAsyncBacktrace(tombstone);

      provider.updateAsyncBacktrace(threadFoo1);

      const newThread = (provider.getChildren() as AsyncBacktrace[]).find(
        t => t.sessionId === 'session-1' && t.koid === 1,
      )!;
      const newTaskA = newThread.children[0];

      const item = provider.getTreeItem(newTaskA);
      assert.strictEqual(item.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);
    });

    it('should insulate expansion state between sessions', function () {
      // taskA1 (Session 1) and taskA2 (Session 2) start collapsed
      const itemA1Before = provider.getTreeItem(taskA1);
      const itemA2Before = provider.getTreeItem(taskA2);
      assert.strictEqual(itemA1Before.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);
      assert.strictEqual(itemA2Before.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);

      // Expand taskA1
      provider.updateTreeItemExpanded(taskA1, true);
      const itemA1After = provider.getTreeItem(taskA1);
      const itemA2After = provider.getTreeItem(taskA2);

      assert.strictEqual(itemA1After.collapsibleState, vscode.TreeItemCollapsibleState.Expanded);
      // Verify taskA2 remains collapsed
      assert.strictEqual(itemA2After.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);
    });
  });

  describe('#reset', function () {
    it('should clear backtraces for specified session', function () {
      provider.reset('session-1');
      const children = provider.getChildren();
      // Should still contain threadFoo2 from session-2
      assert.deepStrictEqual(children, [threadFoo2]);
    });

    it('should clear backtraces for all sessions', function () {
      provider.reset('session-1');
      provider.reset('session-2');
      const children = provider.getChildren();
      assert.deepStrictEqual(children, []);
    });

    it('should fire event', function () {
      let eventsFired = 0;
      provider.onDidChangeTreeData(() => {
        eventsFired++;
      });

      provider.reset('session-1');
      assert.strictEqual(eventsFired, 1);
    });

    it('should reset expansion state', function () {
      provider.updateTreeItemExpanded(taskA1, true);

      // Simulate stop debugging session.
      provider.reset('session-1');

      // Simulate reattach + thread state update.
      provider.updateAsyncBacktrace(threadFoo1);
      const newThread = (provider.getChildren() as AsyncBacktrace[]).find(
        t => t.sessionId === 'session-1' && t.koid === 1,
      )!;
      const newTaskA = newThread.children[0];

      const item = provider.getTreeItem(newTaskA);
      assert.strictEqual(item.collapsibleState, vscode.TreeItemCollapsibleState.Collapsed);
    });

    it('should not throw when already empty', function () {
      provider.reset('session-1');
      provider.reset('session-1');
    });
  });
});
