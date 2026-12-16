Fuchsia VS Code Extension
=========================

The Fuchsia VS Code Extension streamlines Fuchsia development by integrating essential tools and workflows within the editor.

Visit the [fuchsia.dev](https://fuchsia.dev/) reference for a detailed walkthrough of this extension's features, [Using the Fuchsia extension for VS Code](https://fuchsia.dev/fuchsia-src/reference/tools/editors/vscode/fuchsia-ext-using?hl=en).

## Setup
Ensure you have a [Fuchsia source checkout](https://fuchsia.dev/fuchsia-src/get-started/get_fuchsia_source). You may need to configure the path to your ffx tool:
1. Go to `Settings > Extensions > Fuchsia`
2. Set the `Fuchsia: Ffx Path` to the absolute path of your ffx executable.

If not set, the extension will search for ffx in `./tools/ffx` and `./.jiri_root/bin/ffx`.

## Features
All features are accessible via the VS Code command palette <kbd>Ctrl+Shift+P</kbd> or <kbd>Cmd+Shift+P</kbd>. Type "Fuchsia" to see a list of available commands.

![Command palette](https://fuchsia.dev/static/fuchsia-src/reference/tools/editors/vscode/images/extensions/ext-command-palette-fx.png)

### Configure and run builds

  * **fx set**: Interactively select product, board, compilation mode, and packages.
  * **fx build**: Run builds, monitor progress and output in VS Code.
  * **fx serve**: Start and stop the package server.
  * **fx ota**: Trigger an over-the-air update.

### Target management
  * **Target discovery:** List and switch between connected Fuchsia targets.
  * **Target interaction:** Reboot, power off, or capture a snapshot of a connected device.
  * **Emulator control:** Start and stop the Fuchsia emulator (ffx emu).
  * **Log viewer:** Stream logs to dedicated output channel.

### Debug & test
  * **Test explorer**: Run and debug tests within the VS Code UI.
  * **Component explorer**: View and manage component list.
  * **ZXDB debugger**: Attach the zxdb debugger to running processes or components.

### Language support
  * **Syntax highlighting**: For [FIDL] and Component Manifest ([CML]) files.
  * **Build output links**: Makes file paths in build logs clickable to jump directly to the source code.
  * **Problem matcher**: Parses build output to show C++ and Rust errors in the "Problems" panel.

## Tips

### Keybinds for fx build
There are two options to set a keybinds for `fx build`.

Default build task
1. Open the command palette.
2. Select `Terminal > Configure Default Build Task...`
3. Select `Fuchsia Extension: fx build`
4. The command can be run with <kbd>Cmd+Shift+b</kbd> or <kbd>Ctrl+Shift+b</kbd>.

Custom key
1. Open `Preferences: Open Keyboard Shortcuts`
2. Search for `Fuchsia: fx build`
3. Double click keybinding cell and set desired keybind.

# Recommended extensions

* C/C++ [Extension Pack](https://marketplace.visualstudio.com/items?itemName=ms-vscode.cpptools-extension-pack).
* [Bazel](https://marketplace.visualstudio.com/items?itemName=BazelBuild.vscode-bazel) for the Bazel build system.

# Contributing

* [Building the Extension](BUILDING.md): Instructions for development environment setup and building the extension from source.
* [Contributing](CONTRIBUTING.md): Guide for contributors.

# Issues/feedback

* Please report issues/feedback [here](https://bugs.fuchsia.dev/p/fuchsia/issues/entry?components=DeveloperExperience%3EEditorTooling;).

# Legal Notice

Use of the Fuchsia core developer tools is subject to the [Google Terms of Service](https://policies.google.com/terms).
The [Google Privacy Policy](https://policies.google.com/privacy) describes how data is handled in your use of this service.

[FIDL]: https://fuchsia.dev/fuchsia-src/concepts/fidl/overview
[CML]: https://fuchsia.dev/fuchsia-src/concepts/components/v2/component_manifests?hl=en
