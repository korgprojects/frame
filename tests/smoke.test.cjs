const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function boot() {
  const handlers = {};
  const root = { innerHTML: "", addEventListener(type, cb) { handlers[type] = cb; } };
  const saved = new Map();
  const document = {
    getElementById() { return root; },
    querySelector() { return null; },
    addEventListener() {},
    createElement() { return { textContent: "", remove() {} }; },
    body: { appendChild() {} }
  };
  const localStorage = {
    getItem(k) { return saved.get(k) || null; },
    setItem(k, v) { saved.set(k, v); }
  };
  const window = { confirm() { return true; } };
  const context = vm.createContext({ window, document, localStorage, console, Date, Math, JSON, Number, String, Array, Promise, setTimeout() { return 1; }, clearTimeout() {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "catalog.js"), "utf8"), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), context);
  const press = dataset => handlers.click({ target: { closest() { return { dataset }; } } });
  return { root, press, saved, handlers };
}

test("diary, add film, DVD details, watched collection", async () => {
  const x = boot();
  assert.match(x.root.innerHTML, /Дневник/);
  x.press({ tab: "add" });
  assert.match(x.root.innerHTML, /Интерстеллар/);
  x.press({ pick: "tmdb:157336" });
  assert.match(x.root.innerHTML, /IMDb \(демо\)/);
  x.press({ action: "watch" });
  assert.match(x.root.innerHTML, /МОЯ ОЦЕНКА/);
  x.press({ tab: "collection" });
  assert.match(x.root.innerHTML, /Интерстеллар/);
  x.press({ tab: "diary" });
  assert.match(x.root.innerHTML, /Дневник/);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(x.saved.get("frame_state_v2"), "watch saved in browser storage");
});

test("watchlist film goes into archive and can become watched", () => {
  const x = boot();
  x.press({ tab: "add" });
  x.press({ pick: "tmdb:438631" });
  x.press({ action: "plan" });
  assert.match(x.root.innerHTML, /Хочу посмотреть/);
  x.press({ tab: "archive" });
  x.press({ folder: "Хочу посмотреть" });
  assert.match(x.root.innerHTML, /Дюна/);
  x.press({ dvd: "tmdb:438631" });
  assert.match(x.root.innerHTML, /Отметить просмотренным/);
  x.press({ action: "watch" });
  assert.match(x.root.innerHTML, /МОЯ ОЦЕНКА/);
});

test("static source does not contain Telegram bot credentials", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const js = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.match(html, /telegram-web-app\.js/);
  assert.doesNotMatch(html + js, /\b\d{8,12}:[A-Za-z0-9_-]{30,}\b/);
});
