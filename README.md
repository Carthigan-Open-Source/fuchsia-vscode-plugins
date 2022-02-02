Fuchsia extension for VS Code
==============================

# Getting started

VS Code extension development requires [Node.js](https://nodejs.org/en/).

Read about extensions, concepts and guides:
https://code.visualstudio.com/api/get-started/extension-anatomy.


To run the extension:

*  Open this directory in VS Code
* Open the terminal window and run `npm install vsce`
* Click "Run". This will open another instance with the extension installed.

Make sure you set the SDK path under `Settings > Extensions > Fuchsia SDK`.

# Packaging the extension

* Install `vsce` by running  `npm install -g vsce`.
* cd  to vscode-plugins (This directory).
* `vsce package`



Questions? Let us know: fuchsia-editor-team@


# Related extensions

* [clangd](https://marketplace.visualstudio.com/items?itemName=llvm-vs-code-extensions.vscode-clangd) for C++ development.
* [bazel](https://marketplace.visualstudio.com/items?itemName=BazelBuild.vscode-bazel) for the Bazel build system.
