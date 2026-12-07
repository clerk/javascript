---
'@clerk/mosaic': patch
---

Mosaic components now send the same anonymous `COMPONENT_MOUNTED` and `COMPONENT_OPENED` telemetry events as the existing Clerk components. Set `telemetry={false}` on `ClerkProvider` to opt out.
