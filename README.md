Fuchsia extension for VS Code
==============================

Implements the commonly needed functionality for Fuchsia development.

## Features

* View device logs
* Run and debug tests
* Explore and debug components
* [FIDL] and [CML] syntax highlighting

### View device logs

 1. Select a Fuchsia device using the Device Selector in the bottom toolbar:

    ![Device selector](https://fuchsia.dev/static/fuchsia-src/images/vscode-plugin/device-selector.png)

 2. Select "Show log for _device name_" from quick picker:

    ![Show log](https://fuchsia.dev/static/fuchsia-src/images/vscode-plugin/show-logs.png)

 3. View the logs:

    ![Log viewer](https://fuchsia.dev/static/fuchsia-src/images/vscode-plugin/log-viewer.png)

### Run and debug tests

 1. Select the "Testing" tab from the left navigation bar and view the list of
    tests in your current build configuration:

    ![Test explorer](https://fuchsia.dev/static/fuchsia-src/images/vscode-plugin/debug-test.png)

 2. Click the "Run Test" or "Debug Test" button to run or debug the test.
    Double-click the test to jump to the `BUILD.gn` that defines the test.

### Explore and debug components

 1. Select the "Run and Debug" tab from the left navigtaion bar and expand the
    "Fuchsia Components" panel to view the components running on the device:

    ![Component explorer](https://fuchsia.dev/static/fuchsia-src/images/vscode-plugin/debug-component.png)

 2. Click the "Attach Debugger" button to attach the debugger to the component.
    Set a breakpoint by clicking to the left of a line of source code to stop
    the component on that line of code.

 3. Click a component to show more information about that component.

## Settings

### FFX path

The FFX tool path can be set under `Settings > Extensions > Fuchsia SDK`.
If this path is not set, the extension will automatically search for it at:

* `./tools/ffx`
* `./.jiri_root/bin/ffx`

## Tips

### Set fx build as default build task

The default build task can be set under `Terminal > Configure Default Build Task...`.
When set to fx build, the command can be run with <kbd>Cmd+Shift+b</kbd> on Mac
and <kbd>Ctrl+Shift+b</kbd> on Windows and Linux.

# Recommended extensions

* C/C++ [Extension Pack](https://marketplace.visualstudio.com/items?itemName=ms-vscode.cpptools-extension-pack).
* [Bazel](https://marketplace.visualstudio.com/items?itemName=BazelBuild.vscode-bazel) for the Bazel build system.

# Contributing

* Building and Packaging [documentation](BUILDING.md).
* [Contributing](CONTRIBUTING.md).

# Issues/feedback

* Please report issues/feedback [here](https://bugs.fuchsia.dev/p/fuchsia/issues/entry?components=DeveloperExperience%3EEditorTooling;).

# Legal Notice

Use of the Fuchsia core developer tools is subject to the [Google Terms of Service](https://policies.google.com/terms).
The [Google Privacy Policy](https://policies.google.com/privacy) describes how data is handled in your use of this service.

[FIDL]: https://fuchsia.dev/fuchsia-src/concepts/fidl/overview
[CML]: https://fuchsia.dev/fuchsia-src/concepts/components/v2/component_manifests?hl=en
