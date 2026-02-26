# Analytics & Telemetry

Welcome to Fuchsia for VS Code!

As part of the Fuchsia developer tools, this tool uses Google Analytics to report feature usage statistics and basic crash reports. Google may examine the collected data in aggregate to help improve the developer tools, other Fuchsia tools, and the Fuchsia SDK.

To disable reporting from Fuchsia's command-line tools, run:

```bash
ffx config analytics disable
```

To display the current setting, a full list of tools sharing this setting, and what is collected, type:

```bash
ffx config analytics show
```

If you opt out of analytics, an opt-out event will be sent, and then no further information will be sent by the Fuchsia developer tools to Google.

> **Note:** Since your VS Code's telemetry setting is currently off, the Fuchsia for VS Code extension itself will not send analytics.

Thank you!

[See Google's privacy policy](https://policies.google.com/privacy)
