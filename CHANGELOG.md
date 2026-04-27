# April 2026 stable (1.2026040.0)
### Stable (1.2026040.0)
* Overhaul dependencies
  * All used dependencies have been updated to latest stable versions.
  * All unused dependencies have been pruned.
* Began soft transition to `zxdb.updateAsyncBacktrace`.

# March 2026 stable (1.2026030.1)
### Patch (1.2026030.1)
### New Features
* Added an async backtrace debugging pane, which appears under zxdb debug sessions and provides an
  analogous view to VSCode's built-in stack trace pane. \
  NOTE: Support is currently limited to Rust, but support for future languages (e.g., C++) will
  automatically be realized as zxdb adds support for these.

### Stable (1.2026030.0)
* Moved analytics notice to walkthrough.

# February 2026 stable (1.2026020.0)

### New Features
* Open files in Fuchsia Code Search through context menu in the editor and file explorer.
* History of packages is now persistent across sessions.

# January 2026 stable (1.2026010.0)

### New Features
* Significantly speed up test case discovery using multi-stage loading.
* Enabled `--break-on-failure` by default when debugging tests.
* Added a command to change the build output directory.

### Bug Fixes
* Improved debugger reliability by using `fx debug` to manage package servers.
* Made test case discovery more robust with retries, error handling, and manual refresh.
* Fixed issues with rogue debug processes and ensured old sessions are cleaned up before starting new ones.

## August 2025 stable (1.2025080.0)
### New Features
* Build Error Navigation: Added support for file links in build output for C++, Rust, Python, and GN files, allowing for quick navigation to error locations.
* Build Problem Matcher: Added problem matcher that will route C++ and Rust errors from `fx build` to the "Problems" panel.
* Package History: The `fx set` command now includes a history of recently used packages in the quick pick menu for easier selection.

### Bug Fixes
* Fixed an issue where debugging test suites within a test package would fail to attach.
* Fixed syntax highlighting for CML, FIDL, and Fuchsia Log language configurations.

## April 2025 stable (1.2025040.0)
### Patch (1.2025040.1)
* Remove environment variable for Fuchsia Nodename that would disrupt workflows.

### New Features
* Add `fx ota` into the command palette with and without build.
* Reorganize target action list to be more relevant to current target.
* Adjust `fx set` quickpick options to have placeholders for products, compilation mode selection, and previously selected packages.
* Analytics is added to all Fuchsia commands called through the extension.

### Bug Fixes
* Package server language is now symmetrical.

## February 2025 stable (1.2025020.0)

### New Features
* When `fx build` is called from the command palette, the progress notification window shows a truncated output of build status. Users can click (details) which navigates to the Fuchsia Extension output pane.
* Analytics is added to the extension and records `fx build` usage.

### Bug Fixes
* Fix bug where the component list schema was not parsing correctly in the tree view.
* Fix bug where `list products` and `list boards` process would sometimes exit before getting the full list of items.

## December 2024 stable (1.2024061.2024120200)

### New Features

* Added a Task Explorer which lets users to view and manage running jobs,
  processes, and threads. Also added the ability to attach to processes.
* Introduced an `fx build` task within the task provider.

### Enhancements

* Improved the display of emulator (`fx emu`) state changes (`start`, `stop`,
  `reboot`) by adding progress indicators in the status bar when triggered
  through the command palette. Enhanced the `fx build` task progress display to
  use new message percentages.
* Updated the VS Code extension engine to v1.75 or greater, simplifying
  extension activation.

### Bug Fixes

* Removed calls to a deprecated analytics library and lingering references
  to a removed logging view.

## June 2024 stable (1.2024060.0)

- Fix bug with the test integration when the build directory has been excluded
  from VS Code's workspace.

## May 2024 stable (1.2024050.0)

- Component explorer lets you see what components are running on the device
  and debug those components.
- Test explorer lets you see run and debug tests.
- Replaced custom log viewer with VS Code's built-in log viewer interface.

## November 2022 stable (1.2022110.0)

- Stability improvements to the debugger
- Automatic port chosing in the debugger (resolves issues around multiple
  instances of the debugger running at once)

### Known Issues

- After switching to the log viewer pane, you will have to press enter on your
  active filter again to get it to display log lines

## October 2022 Stable (1.2022100.0)

- Added syntax highlighting for CML files

- Added Fuchsia device snapshots

- Log viewer
  * Added play/pause, word-wrap buttons
  * Improved text formatting
  * Search
    * Arbitrary logical expression of ANDs and ORs with any level of nesting are now supported
    * Added Regex functionality
    * Fix pid/tid keyword
    * Support any free form string as a filter input
    * Added "warning" alias for severity
    * Handle escape characters

- User Interface
  * Improve stability and responsiveness when querying for devices
  * Display device connection status in the status bar

## August 2022 Stable (1.2022080.0)

- Late activation: the plugin will now activate when you

  * run commands associated with Fuchsia
  * edit a CML or FIDL file
  * open the log viewer
  * have ffx in one of the auto-discover locations

  It will no longer activate at vscode startup

- Minor improvements to the log viewer (hover, don't show on startup, formatting)
