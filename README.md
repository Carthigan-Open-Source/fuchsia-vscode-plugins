Fuchsia extension for VS Code
==============================

# What does it do?

The Fuchsia VS Code extension integrates the commonly needed tasks for Fuchsia development
into VS Code.

__This is a Work In Progress__ Currently supporting:

* Commands for:
  * Saying Hello
  * Submitting Feedback to the issue tracker
* A Fuchsia View container
  * List of Fuchsia targets.
* Configuration parameters


# Getting started

VS Code extension development requires [Node.js](https://nodejs.org/en/).

Read about extensions, concepts and guides:
https://code.visualstudio.com/api/get-started/extension-anatomy.


To run the extension:

* Open this directory in VS Code
* Open the terminal window and run `npm install vsce`
* Click "Run". This will open another instance with the extension installed.

# Settings

## FFX path
The FFX path can be set under `Settings > Extensions > Fuchsia SDK`. If a path is not set, the
extension will automatically search and set it if it can find it at:
* tools/ffx
* .jiri_root/bin/ffx

# Packaging the extension

* Install `vsce` by running  `npm install -g vsce`.
* cd  to vscode-plugins (This directory).
* `npm install`
* `npm run clean`
* `npm run test`
* `vsce package`

# Sharing internal to Google

Note: We're working on build and publish workflow that complies with
  Google's internal practices. It is coming soon to the extension
  marketplace.

In the meantime, Googlers building the extension, please copy it to

`$ cp vscode-fuchsia-0.0.2.vsix  /google/data/rw/teams/tq-devrel/vscode-extensions/`


Questions? Let us know: fuchsia-editor-team@


# Related extensions

* [clangd](https://marketplace.visualstudio.com/items?itemName=llvm-vs-code-extensions.vscode-clangd) for C++ development.
* [bazel](https://marketplace.visualstudio.com/items?itemName=BazelBuild.vscode-bazel) for the Bazel build system.
