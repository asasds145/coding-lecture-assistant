'use strict';

const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');

const ROOT = resolve(__dirname, '..', '..');
const read = (path) => readFileSync(resolve(ROOT, path), 'utf8');

test('student page is install-free, read-only, caption-off, and uses local highlighting', () => {
  const html = read('web/index.html');
  assert.match(html, /<html lang="ko">/);
  assert.match(html, /id="caption-toggle" type="checkbox"/);
  assert.doesNotMatch(html, /id="caption-toggle"[^>]*checked/);
  assert.match(html, /(?:\.\/|\/)vendor\/highlight\.min\.js/);
  assert.doesNotMatch(html, /<script[^>]+https?:\/\//);
  assert.doesNotMatch(html, /contenteditable/i);
  assert.match(html, /id="download-file"/);
  assert.match(html, /id="follow-toggle"[^>]*checked/);
  assert.ok(statSync(resolve(ROOT, 'web/vendor/highlight.min.js')).size > 50_000);
});

test('student transport is WebSocket-only and API credentials stay local', () => {
  const socket = read('web/src/websocket-client.js');
  const app = read('web/src/app.js');
  const llm = read('web/src/llm-adapter.js');
  assert.match(socket, /new this\.WebSocketImpl/);
  assert.doesNotMatch(socket + app, /EventSource/);
  assert.doesNotMatch(socket, /apiKey|profile/i);
  assert.match(llm, /sessionStorageRef/);
  assert.match(llm, /localStorageRef/);
  assert.match(llm, /Authorization: `Bearer \$\{apiKey\}`/);
});

test('AI cards expose code ranges and the teacher pane has range marker styles', () => {
  const html = read('web/index.html');
  const app = read('web/src/app.js');
  const css = read('web/styles.css');
  const codeLineRule = css.match(/\.code-line\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(app, /formatCodeRange/);
  assert.match(app, /ai-explanation-bracket/);
  assert.doesNotMatch(app, /ai-explanation-range/);
  assert.doesNotMatch(app, /pointerenter/);
  assert.doesNotMatch(app, /pointerleave/);
  assert.match(html, /class="range-toggle ghost-button hidden" type="button" aria-pressed="false"/);
  assert.match(app, /rangeToggle\.addEventListener\("click"/);
  assert.match(app, /aria-pressed/);
  assert.match(app, /CARD_INTERACTIVE_SELECTOR/);
  assert.match(app, /clearSelectionForRangeLessCard\(card\)/);
  assert.doesNotMatch(app, /card\.setAttribute\("role", "button"\)/);
  assert.match(codeLineRule, /display:\s*inline/);
  assert.doesNotMatch(codeLineRule, /padding-right/);
  assert.match(css, /#teacher-code\s*\{[^}]*position:\s*relative[^}]*padding-right:/);
  assert.match(css, /#teacher-code \.ai-explanation-bracket\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /#teacher-code \.ai-explanation-bracket\s*\{[^}]*background:\s*linear-gradient/);
  assert.doesNotMatch(css, /#teacher-code \.code-line\.ai-explanation-range/);
  assert.match(app, /getBoundingClientRect/);
  assert.match(app, /scrollExplanationRangeIntoView/);
  assert.match(app, /scroller\.scrollTo\(\{ top: Math\.max\(0, targetTop\), behavior: "smooth" \}\)/);
  assert.match(css, /data-explanation-label/);
});

test('AI assistant theme is student-controlled and persisted locally', () => {
  const html = read('web/index.html');
  const app = read('web/src/app.js');
  const css = read('web/styles.css');
  assert.match(html, /id="ai-theme-toggle"/);
  assert.match(app, /codingLecture\.aiPanelTheme\.v1/);
  assert.match(app, /localStorage\.setItem\(AI_PANEL_THEME_KEY/);
  assert.match(css, /\.ai-panel\[data-theme="light"\]/);
});
