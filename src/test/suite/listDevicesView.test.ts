// Copyright 2022 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.
import * as assert from 'assert';

import * as vscode from 'vscode';


import { createStubInstance } from 'sinon';

import { ListDevicesDataProvider, DeviceTreeItem } from "../../listDevicesView";
import { Ffx, FuchsiaDevice } from '../../ffx';


function setupModel(data: { [key: string]: FuchsiaDevice }): Promise<ListDevicesDataProvider> {

  return new Promise<ListDevicesDataProvider>((resolve, reject) => {
    let ffxTools = createStubInstance(Ffx);
    ffxTools.getTargetList.resolves(data);
    let model = new ListDevicesDataProvider(ffxTools);
    model.refresh().then(() => { resolve(model); });
  });
}

const TARGET_LIST_DATA = {
  "nodeA": new FuchsiaDevice({
    "nodename": "NodeA"
  }),
  "<unknown>": new FuchsiaDevice({
    "nodename": "<unknown>"
  })
};

suite('List devices tests', () => {

  // This test doesn't care about data order of the same depth level e.g. {nodeA, nodeB}.
  // Note: This test assumes that each node string-key is unique. Use a map instead of a set to
  // remove this limitation.
  test('Verify model expansion & data', () => {

    setupModel(TARGET_LIST_DATA).then(model => {
      // roots should be the number of devices.
      let roots: DeviceTreeItem[] = model.getChildren();
      assert.strictEqual(roots.length, Object.keys(TARGET_LIST_DATA).length);

      for (let i in roots) {
        let children = model.getChildren(roots[i]);
        // assert the number of expected children is the the number of properties in FuchsiaDevice.
        assert.strictEqual(children.length, 5);

        for (let grandchild in children) {
          //assert all these children have no children
          assert.strictEqual(model.getChildren(children[grandchild]).length, 0);
          // assert the parent of these is roots[i].
          assert.deepStrictEqual(model.getParent(children[grandchild]), roots[i]);
        }
      }
    });
  });

});
test('Verify model parent/children', () => {

  setupModel(TARGET_LIST_DATA).then(model => {

    // roots should be the number of devices.
    let roots: DeviceTreeItem[] = model.getChildren();
    assert.strictEqual(roots.length, Object.keys(TARGET_LIST_DATA).length);

    for (let i in roots) {
      let children = model.getChildren(roots[i]);
      for (let grandchild in children) {
        //assert all these children have no children
        assert.strictEqual(model.getChildren(children[grandchild]).length, 0);
        // assert the parent of these is roots[i].
        assert.deepStrictEqual(model.getParent(children[grandchild]), roots[i]);
      }
      //assert roots have no parent
      assert.strictEqual(model.getParent(roots[i]), null);
    }

  });
});