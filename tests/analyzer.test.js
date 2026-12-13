import test from "node:test";
import assert from "node:assert/strict";

import {
  analyzeText,
  compareAnalyses,
  countSyllables,
  escapeHtml,
  getSamples,
  highlightText,
  splitSentences,
  tokenize,
} from "../analyzer.js";

test("tokenize keeps English words and contractions", () => {
  assert.deepEqual(tokenize("Don't stop — language-data matters."), [
    "don't",
    "stop",
    "language",
    "data",
    "matters",
  ]);
});

test("splitSentences separates terminal punctuation", () => {
  assert.equal(splitSentences("One short sentence. A second one! Is there a third?").length, 3);
});

test("countSyllables produces conservative estimates", () => {
  assert.equal(countSyllables("data"), 2);
  assert.equal(countSyllables("language"), 2);
  assert.equal(countSyllables("cat"), 1);
});

test("analyzeText returns bounded, internally consistent metrics", () => {
  const samples = getSamples();
  const analysis = analyzeText(samples.left, { label: "A" });
  assert.equal(analysis.label, "A");
  assert.ok(analysis.stats.wordCount > 50);
  assert.ok(analysis.stats.sentenceCount > 3);
  assert.ok(analysis.stats.lexicalDiversity > 0);
  assert.ok(analysis.scores.writing >= 0 && analysis.scores.writing <= 100);
  assert.ok(analysis.topWords.length > 0);
  assert.ok(analysis.topCollocations.length > 0);
});

test("compareAnalyses detects shared vocabulary and produces advice", () => {
  const samples = getSamples();
  const left = analyzeText(samples.left);
  const right = analyzeText(samples.right);
  const comparison = compareAnalyses(left, right);
  assert.ok(comparison.lexicalSimilarity >= 0 && comparison.lexicalSimilarity <= 100);
  assert.ok(comparison.vocabularyOverlap >= 0 && comparison.vocabularyOverlap <= 100);
  assert.ok(comparison.sharedWords.length > 0);
  assert.ok(comparison.suggestions.length >= 1);
  assert.ok(comparison.suggestions.length <= 5);
});

test("highlightText escapes HTML before adding annotations", () => {
  const analysis = analyzeText(
    "Research <script>alert('x')</script> however demonstrates significant evidence.",
  );
  const highlighted = highlightText(analysis);
  assert.equal(highlighted.includes("<script>"), false);
  assert.equal(highlighted.includes("&lt;"), true);
  assert.equal(highlighted.includes("mark-academic"), true);
  assert.equal(highlighted.includes("mark-link"), true);
});

test("escapeHtml covers all basic HTML metacharacters", () => {
  assert.equal(
    escapeHtml(`<a href="x">'&'</a>`),
    "&lt;a href=&quot;x&quot;&gt;&#039;&amp;&#039;&lt;/a&gt;",
  );
});
