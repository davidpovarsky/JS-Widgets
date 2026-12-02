# Nearby transit widget

`index.html` is a browser widget that loads the stop catalog, finds the nearest two stops, and displays KavNav realtime arrivals through the configured proxy. Location comes from browser geolocation with the existing configured fallbacks. Static map tiles use the existing map provider configuration. The proxy, location service and map provider infrastructure are outside this repository.

## Realtime result states

A successful response with no arrivals remains a valid empty result. An HTTP, network or decoding failure is shown as unavailable data, rather than as proof that no buses are expected.

When one stop fails, successful arrivals remain visible and the failed stop and update label show a partial result. If every stop fails after a successful render, the last displayed snapshot and update label are retained with a visible warning that the data is from the previous update. On an initial total failure, the stop cards show that realtime data is unavailable and no successful update time is claimed.

The update label uses the most recent available `lastSnapshot` or `lastVehicleReport` timestamp from successful responses, following the existing timestamp-selection helper. If none is provided, the label says the data was checked at the request time; it does not claim a provider observation time. The established thirty-second refresh cadence continues after transient errors. Stopping the loading overlay does not clear an error or partial-result warning; the next refresh clears that warning before its new result is evaluated.

The change does not add a persistent cache or change the existing backend response schema, location policy, endpoint URLs, map configuration or permissions. Device and service acceptance remain separate from the offline regression checks.

## Focused offline verification

With Node.js 24 or newer:

```sh
node --test --test-reporter=tap tests/realtime-state.test.cjs
```

The fixture extracts the actual HTTP decoder, arrival extraction, timestamp, rendering and refresh functions from `index.html`. It uses controlled DOM, location, map, clock, timer and HTTP boundaries. It verifies real empty results, successful arrivals, HTTP/network failures, partial results, timestamps, retained prior data, recovery and retry scheduling. It also parses the complete inline script without executing app startup. All requests are restricted to a synthetic `.invalid` origin; no live provider, location, tile, push or credential call occurs.

This fixture establishes the selected function contracts. It does not claim browser layout, physical-device acceptance, live proxy compatibility, credential validity or deployment success.
