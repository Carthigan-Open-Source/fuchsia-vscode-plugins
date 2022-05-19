Fuchsia extension for VS Code
==============================

# What does it do?

The Fuchsia VS Code extension integrates the commonly needed tasks for Fuchsia developmen
into VS Code.

__This is a Work In Progress__ Currently supporting:

* Commands for:
  * Saying Hello
  * Submitting Feedback to the issue tracker
* A Fuchsia View container
  * List of Fuchsia targets.
* Configuration parameters


# Getting started

VS Code extension development requires [Node.js][node-official].
Our development workflow has been tested with 1.17.9, but newer versions should
work.  Older versions may break.

You can install a recent copy of Node by any of the following

a. Downloading Node from [its website][node-official] and placing it on your `PATH`
b. Downloading Node via [nvm][nvm]
c. Downloading Node from [CIPD][node-cipd] and placing it on your `PATH`

[node-official]: https://nodejs.org/en/
[nvm]: https://github.com/nvm-sh/nvm
[node-cipd]: https://chrome-infra-packages.appspot.com/p/infra/3pp/tools/nodejs/linux-amd64/+/latest

Read about extensions, concepts and guides:
https://code.visualstudio.com/api/get-started/extension-anatomy.


To run the extension:

* Open this directory in VS Code
* Open the terminal window and run `npm install vsce`
* Click "Run". This will open another instance with the extension installed.

# Settings

## FFX path

The FFX path can be set under `Settings > Extensions > Fuchsia SDK`. If a path
is not set, the extension will automatically search and set it if it can find
it at:

* tools/ffx
* .jiri_root/bin/ffx

# Packaging the extension

* cd to vscode-plugins (This directory).
* `git clean -xdf` [^3] (WARNING: this will delete ***everything*** not tracked by git)
* `npm ci` [^1]
* `npm test`
* `npx vsce package` [^2]

# Sharing internal to Google

Note: We're working on build and publish workflow that complies with Google's
internal practices. It is coming soon to the extension marketplace.

In the meantime, Googlers building the extension, please copy it to

`$ cp vscode-fuchsia-0.0.2.vsix  /google/data/rw/teams/tq-devrel/vscode-extensions/`


Questions? Let us know: fuchsia-editor-team@

# Building Notes

* You can update the files included from
  `google/material-design-icons` by editing
  [third_party/.material-design-icons-config.json](third_party/.material-design-icons-config.json)
  then running [.update-material.sh](.update-material.sh) [^4]


# Related extensions

* [clangd](https://marketplace.visualstudio.com/items?itemName=llvm-vs-code-extensions.vscode-clangd) for C++ development.
* [bazel](https://marketplace.visualstudio.com/items?itemName=BazelBuild.vscode-bazel) for the Bazel build system.

[^1]: `npm ci` is like `npm install`, except that it re-downloads a clean copy of the
      `node_modules` directory *using `package-lock.json`* and errors out if
	  `package-lock.json` ii out of sync with `package.json`

[^2]: `npx` runs commands from npm packages without having to globally install them

[^3]: this cleans out any files that are not tracked by git, to ensure we have a clean build,      in case we missed anything in our `.vscodeignore`

[^4]: Requires `jq` and `wget` (you probably already have them around, though)
