Fuchsia extension for VS Code
==============================

This VS Code extension implements the commonly needed functionality for Fuchsia development.

__This is a Work In Progress__ Currently supporting:

* Interacting with the fuchsia target device.
  * Setting the default target.
  * Sending commands to the target.
* Debugging C/C++ components.
* Filtering and listening to target logs.
* [FIDL](https://fuchsia.dev/fuchsia-src/concepts/fidl/overview) syntax highlighting

## FFX path settings

The FFX tool path can be set under `Settings > Extensions > Fuchsia SDK`.
If this path is not set, the extension will automatically search for it at:

* ./tools/ffx
* ./.jiri_root/bin/ffx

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
