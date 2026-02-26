# Analytics & Telemetry

Welcome to Fuchsia for VS Code!

Fuchsia developer tools, including:

- device_launcher
- ffx
- fidlcat
- Fuchsia extension for VS Code
- Fuchsia Snapshot Viewer
- scrutiny verify routes
- symbol-index
- symbolizer
- zxdb

use Google Analytics to report feature usage statistics and basic crash reports. Google may examine the collected data in aggregate to help improve these tools, other Fuchsia tools, and the Fuchsia SDK.

Analytics are not sent on this very first run. To disable reporting from Fuchsia's command-line tools, run:

```bash
ffx config analytics disable
```

To display the current setting and what is collected, run:

```bash
ffx config analytics show
```

If you opt out of analytics, an opt-out event will be sent, and then no further information will be sent by the Fuchsia developer tools to Google.

> **Note:** Since your VS Code's telemetry setting is currently off, the Fuchsia for VS Code extension itself will not send analytics.

By using Fuchsia developer tools, you agree to the Google Terms of Service.

> **Note:** The [Google Privacy Policy](https://policies.google.com/privacy) describes how data is handled in your use of this service.

[See Google's privacy policy](https://policies.google.com/privacy)
