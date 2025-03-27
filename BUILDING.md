# Build instructions

## Prerequisites

Developing VS Code extensions requires [Node.js][node-official].
The development workflows have been tested with Node.js 1.63.

* Install Node.js from any of the following:

  * Download Node.js with [nvm][nvm].
  * Download Node.js from [the Node.js website][node-official] and add it to your
    `PATH`.
  * Download Node.js from [CIPD][node-cipd] and add it to your `PATH`.

* Read about extensions, concepts and guides:

  * [Extension Anatomy](https://code.visualstudio.com/api/get-started/extension-anatomy).

## Build and run

To build and run the extension:

1. Open this directory (`vscode-plugins`) in VS Code.
2. Open the terminal window and run `npm install`.
3. On the left side Run/Debug pane, click **Run**.

   This opens another VS Code instance with the extension installed.

## Test

To test the extension:

1. Run `npm test`.

## Package the extension

1. Open this directory (`vscode-plugins`) in VS Code:

   ```shell
   cd ~/vscode-plugins
   ```

1. Remove any files that are not tracked by git and are not listed in
   `.vscodeignore`:

   Note: This ensures a clean build.

   ```shell
   git clean -xdf
   ```

1. Do a clean npm install:

   Note: `npm ci` is like `npm install`, except that it re-downloads a clean
   copy of the `node_modules` directory *using `package-lock.json`* and errors
   out if `package-lock.json` is out of sync with `package.json`.

   ```shell
   npm ci
   ```

1. Test the npm install:

   ```shell
   npm test
   ```

1. Package the extension:

   ```shell
   npx vsce package --baseContentUrl https://fuchsia.googlesource.com/vscode-plugins/+/refs/heads/main/
   ```

[node-official]: https://nodejs.org/en/
[nvm]: https://github.com/nvm-sh/nvm
[node-cipd]: https://chrome-infra-packages.appspot.com/p/infra/3pp/tools/nodejs/linux-amd64/+/latest
