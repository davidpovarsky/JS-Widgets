'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

// Actual HTTP decoding, arrival extraction, rendering and refresh functions run
// against controlled DOM/location/map/timer/HTTP boundaries. No live network.
const sourcePath = process.env.SOURCE_HTML_PATH || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(sourcePath, 'utf8');
const inline = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(text => text.includes('async function loadAllData()'));
assert.ok(inline, 'Actual inline widget implementation must exist');

function section(start, end) {
  const first = inline.indexOf(start);
  const last = inline.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, 'Actual source section markers must match');
  return inline.slice(first, last);
}
const functions = [
  section('  function formatDistance(meters)', '  // חישוב מרחק בין נקודות'),
  section('  async function fetchRealtimeData(stopCode)', '  // מפה סטטית'),
  section('function groupArrivalsByRoute(arrivals', 'async function fetchLastLocationFromGAS()'),
  section('  function setLoading(show, message', '  // רענון ידני'),
].join('\n');

function element() {
  const classes = new Set();
  return { innerHTML: '', textContent: '', style: {}, classList: {
    add: value => classes.add(value), remove: value => classes.delete(value),
    contains: value => classes.has(value),
  } };
}

function harness() {
  const RealDate = Date;
  let now = RealDate.parse('2026-12-02T08:30:00Z');
  class TestDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const stops = [
    { stopCode: '100', stopName: 'Synthetic stop one', lat: 31, lon: 35, distance: 10 },
    { stopCode: '101', stopName: 'Synthetic stop two', lat: 31, lon: 35, distance: 20 },
  ];
  const responsePlans = new Map();
  const timers = new Map();
  let timerID = 0;
  let stopsFailure = false;
  const loadingTitle = element();
  const spinner = element();
  const sandbox = {
    Date: TestDate, AbortController,
    console: { error() {}, warn() {} },
    setTimeout(fn, delay) { timers.set(++timerID, { fn, delay }); return timerID; },
    clearTimeout(id) { timers.delete(id); },
    REALTIME_BASE_URL: 'https://offline.invalid/realtime',
    PROXY_BASE_URL: 'https://offline.invalid/proxy',
    FETCH_TIMEOUT: 12000, DATA_REFRESH_MS: 30000, MAP_REFRESH_MS: 600000,
    MAP_MOVE_METERS: 80, MAX_STATIONS: 2, MAX_TIMES_PER_ROUTE: 3,
    MAX_ARRIVALS_PER_STOP: 3, TIME_DISPLAY_MODE: 'minutes', SVG_STOP: '', SVG_BUS: '',
    refreshTimeout: null, currentLocation: null, lastMapCenter: null,
    lastMapUpdateAt: 0, hasRealtimeSnapshot: false,
    updateTimeEl: element(), stopsInner: element(), errorMessageEl: element(),
    loadingEl: Object.assign(element(), { querySelector: () => loadingTitle }),
    refreshBtn: { querySelector: () => spinner },
    async getUserLocation() { return { lat: 31, lon: 35 }; },
    async loadStopsData() { if (stopsFailure) throw new Error('Synthetic stops load failure'); return stops; },
    findNearestStops(_lat, _lon, loaded) { return loaded; },
    haversineDistance() { return 0; }, updateStaticMap() {},
    escapeHtml(value) { return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'); },
    async fetch(url) {
      const proxy = new URL(url);
      assert.equal(proxy.origin, 'https://offline.invalid', 'Live network is forbidden');
      const endpoint = new URL(proxy.searchParams.get('url'));
      assert.equal(endpoint.origin, 'https://offline.invalid');
      const code = endpoint.searchParams.get('stopCode');
      const plan = responsePlans.get(code) || { body: { vehicles: [] } };
      if (plan.networkFailure) throw new Error('Synthetic network rejection');
      return {
        ok: !plan.status || plan.status < 400, status: plan.status || 200,
        statusText: 'Synthetic status',
        text: async () => JSON.stringify(plan.body || { vehicles: [] }),
      };
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(functions, sandbox, { filename: 'actual-widget-functions.js' });
  return {
    sandbox,
    plan(code, value) { responsePlans.set(code, value); },
    failStops(value = true) { stopsFailure = value; },
    advance(milliseconds) { now += milliseconds; },
    run() { return sandbox.loadAllData(); },
    refreshTimers() { return [...timers.values()].filter(timer => timer.delay === 30000); },
    arrival(code, route = '7') { return { vehicles: [{ trip: {
      gtfsInfo: { routeNumber: route, headsign: 'Synthetic destination' },
      onwardCalls: { calls: [{ stopCode: code, eta: new TestDate(now + 600000).toISOString() }] },
    } }] }; },
  };
}

test('the complete inline script parses without running startup or credentials', () => {
  new vm.Script(inline, { filename: 'index-inline.js' });
});

test('genuine successful empty responses retain the no-arrivals state and refresh cadence', async () => {
  const h = harness(); await h.run();
  assert.match(h.sandbox.stopsInner.innerHTML, /אין הגעות צפויות/);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'none');
  assert.equal(h.refreshTimers().length, 1);
  assert.equal(h.sandbox.loadingEl.style.display, 'none');
});

test('successful real arrivals still render route and destination', async () => {
  const h = harness(); h.plan('100', { body: h.arrival('100') }); await h.run();
  assert.match(h.sandbox.stopsInner.innerHTML, /Synthetic destination/);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'none');
});

test('reported provider timestamps drive the data update label', async () => {
  const h = harness();
  h.plan('100', { body: { vehicles: [], lastSnapshot: '2026-12-02T08:10:00Z' } });
  h.plan('101', { body: { vehicles: [], lastVehicleReport: '2026-12-02T08:20:00Z' } });
  await h.run();
  const expected = h.sandbox.formatTime(new h.sandbox.Date('2026-12-02T08:20:00Z'));
  assert.equal(h.sandbox.updateTimeEl.textContent, 'עודכן ' + expected);
});

test('without provider timestamps the label reports a check rather than claimed data freshness', async () => {
  const h = harness(); await h.run();
  assert.match(h.sandbox.updateTimeEl.textContent, /^נבדק /);
});

test('first-load HTTP failures show unavailable data instead of a valid empty result', async () => {
  const h = harness(); h.plan('100', { status: 503 }); h.plan('101', { status: 503 }); await h.run();
  assert.doesNotMatch(h.sandbox.stopsInner.innerHTML, /אין הגעות צפויות/);
  assert.match(h.sandbox.stopsInner.innerHTML, /אינם זמינים/);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'block');
  assert.equal(h.sandbox.updateTimeEl.textContent, '');
});

test('partial failure preserves successful arrivals and labels the failed stop and partial state', async () => {
  const h = harness(); h.plan('100', { body: h.arrival('100') }); h.plan('101', { networkFailure: true });
  await h.run();
  assert.match(h.sandbox.stopsInner.innerHTML, /Synthetic destination/);
  assert.match(h.sandbox.stopsInner.innerHTML, /אינם זמינים/);
  assert.match(h.sandbox.updateTimeEl.textContent, /נתונים חלקיים/);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'block');
});

test('a top-level data error remains visible after the loading overlay stops', async () => {
  const h = harness(); h.failStops(); await h.run();
  assert.match(h.sandbox.errorMessageEl.textContent, /Synthetic stops load failure/);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'block');
  assert.equal(h.sandbox.loadingEl.style.display, 'none');
});

test('a failed refresh still schedules the established thirty-second retry', async () => {
  const h = harness(); h.failStops(); await h.run();
  assert.equal(h.refreshTimers().length, 1);
});

test('a later total outage retains the previously rendered valid snapshot', async () => {
  const h = harness(); h.plan('100', { body: h.arrival('100') }); await h.run();
  const previous = h.sandbox.stopsInner.innerHTML;
  h.advance(60000); h.plan('100', { status: 503 }); h.plan('101', { status: 503 }); await h.run();
  assert.equal(h.sandbox.stopsInner.innerHTML, previous);
  assert.equal(h.sandbox.errorMessageEl.style.display, 'block');
  assert.match(h.sandbox.errorMessageEl.textContent, /הקודם/);
});

test('a total outage does not advance the last valid update label', async () => {
  const h = harness(); await h.run(); const previous = h.sandbox.updateTimeEl.textContent;
  h.advance(60000); h.plan('100', { status: 503 }); h.plan('101', { status: 503 }); await h.run();
  assert.equal(h.sandbox.updateTimeEl.textContent, previous);
});

test('a recovered successful refresh clears the previous error and leaves one timer', async () => {
  const h = harness(); h.failStops(); await h.run(); h.failStops(false); await h.run();
  assert.equal(h.sandbox.errorMessageEl.style.display, 'none');
  assert.equal(h.refreshTimers().length, 1);
  assert.match(h.sandbox.stopsInner.innerHTML, /אין הגעות צפויות/);
});
