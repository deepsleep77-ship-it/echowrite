import {
  analyzeText,
  compareAnalyses,
  escapeHtml,
  getSamples,
  highlightText,
  referenceData,
  splitSentences,
  tokenize,
} from "./analyzer.js";

const $ = (selector) => document.querySelector(selector);

const elements = {
  textA: $("#text-a"),
  textB: $("#text-b"),
  countA: $("#count-a"),
  countB: $("#count-b"),
  fileA: $("#file-a"),
  fileB: $("#file-b"),
  analyze: $("#analyze"),
  loadSample: $("#load-sample"),
  heroDemo: $("#hero-demo"),
  clearAll: $("#clear-all"),
  inlineMessage: $("#inline-message"),
  resultTimestamp: $("#result-timestamp"),
  scoreOrbitA: $("#score-orbit-a"),
  scoreOrbitB: $("#score-orbit-b"),
  scoreA: $("#score-a"),
  scoreB: $("#score-b"),
  scoreLabelA: $("#score-label-a"),
  scoreLabelB: $("#score-label-b"),
  scoreCaptionA: $("#score-caption-a"),
  scoreCaptionB: $("#score-caption-b"),
  similarityValue: $("#similarity-value"),
  similarityLabel: $("#similarity-label"),
  similarityBar: $("#similarity-bar"),
  overlapValue: $("#overlap-value"),
  sharedCount: $("#shared-count"),
  metricTable: $("#metric-table"),
  findingList: $("#finding-list"),
  wordsA: $("#words-a"),
  wordsB: $("#words-b"),
  sentenceRhythm: $("#sentence-rhythm"),
  collocationsA: $("#collocations-a"),
  collocationsB: $("#collocations-b"),
  sharedWords: $("#shared-words"),
  uniqueA: $("#unique-a"),
  uniqueB: $("#unique-b"),
  annotatedText: $("#annotated-text"),
  radarCanvas: $("#radar-canvas"),
  copyFindings: $("#copy-findings"),
  downloadReport: $("#download-report"),
  toast: $("#toast"),
  referenceCount: $("#reference-count"),
};

let currentAnalysis = null;
let toastTimer = null;
let saveTimer = null;

function countWords(text) {
  return tokenize(text).length;
}

function updateCounters() {
  for (const [textarea, target] of [
    [elements.textA, elements.countA],
    [elements.textB, elements.countB],
  ]) {
    const words = countWords(textarea.value);
    const chars = textarea.value.length;
    target.textContent = `${words.toLocaleString("zh-CN")} 个单词 · ${chars.toLocaleString("zh-CN")} 个字符`;
  }
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(
        "echowrite:texts",
        JSON.stringify({ left: elements.textA.value, right: elements.textB.value }),
      );
    } catch {
      // Storage may be disabled; the analysis still works for the current session.
    }
  }, 250);
}

function restoreTexts() {
  try {
    const stored = JSON.parse(localStorage.getItem("echowrite:texts") || "null");
    if (stored?.left && stored?.right) {
      elements.textA.value = stored.left;
      elements.textB.value = stored.right;
      return true;
    }
  } catch {
    // Ignore malformed or unavailable storage.
  }
  return false;
}

function setSamples() {
  const samples = getSamples();
  elements.textA.value = samples.left;
  elements.textB.value = samples.right;
  updateCounters();
  scheduleSave();
}

function formatDate(date) {
  const formatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return formatter.format(date).replace(/\//g, ".");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), 2200);
}

function scoreLabel(score) {
  if (score >= 82) return "表达有辨识度";
  if (score >= 68) return "语言轮廓稳定";
  if (score >= 52) return "仍有明显提升空间";
  return "建议重点重写";
}

function scoreCaption(analysis) {
  const dimensions = [
    ["词汇表达", analysis.scores.lexical],
    ["句法节奏", analysis.scores.sentence],
    ["逻辑衔接", analysis.scores.cohesion],
    ["学术用词", analysis.scores.academic],
    ["可读性", analysis.scores.readability],
  ].sort((a, b) => a[1] - b[1]);
  return `优先改善：${dimensions[0][0]}`;
}

function metricDirection(key, difference) {
  if (key === "wordCount" || key === "averageSentenceLength") return "neutral";
  if (Math.abs(difference) < 0.5) return "neutral";
  return difference > 0 ? "positive" : "negative";
}

function formatMetricValue(value, suffix = "") {
  const number = Number(value);
  const formatted = Number.isInteger(number) ? number.toLocaleString("zh-CN") : number.toFixed(1);
  return `${formatted}${suffix}`;
}

function renderMetrics(comparison) {
  elements.metricTable.innerHTML = comparison.rows
    .map((row) => {
      const difference = Number(row.left) - Number(row.right);
      const maximum = Math.max(Number(row.left), Number(row.right), 1);
      const direction = metricDirection(row.key, difference);
      const sign = difference > 0 ? "+" : "";
      const delta = `${sign}${Number.isInteger(difference) ? difference : difference.toFixed(1)}`;
      return `
        <div class="metric-row">
          <span class="metric-name">${escapeHtml(row.label)}</span>
          <span class="metric-value">${formatMetricValue(row.left, row.suffix)}</span>
          <div class="metric-track" aria-hidden="true">
            <span class="bar-a" style="width:${(Number(row.left) / maximum) * 100}%"></span>
            <span class="bar-b" style="width:${(Number(row.right) / maximum) * 100}%"></span>
          </div>
          <span class="metric-delta delta-${direction}">${delta}</span>
          <span class="metric-value right">${formatMetricValue(row.right, row.suffix)}</span>
        </div>`;
    })
    .join("");
}

function renderFindings(suggestions) {
  elements.findingList.innerHTML = suggestions
    .map(
      (item, index) => `
        <article class="finding-item">
          <span class="finding-tag">${escapeHtml(item.tag)}</span>
          <h4>${escapeHtml(item.title)}</h4>
          <p>${escapeHtml(item.body)}</p>
          <span class="finding-number">${String(index + 1).padStart(2, "0")}</span>
        </article>`,
    )
    .join("");
}

function renderWordBars(container, words, variant) {
  const maximum = Math.max(...words.map((item) => item.count), 1);
  container.innerHTML = words
    .map(
      (item) => `
        <div class="word-bar word-bar-${variant}">
          <span title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
          <span class="word-bar-track"><i style="width:${(item.count / maximum) * 100}%"></i></span>
          <span>${item.count}</span>
        </div>`,
    )
    .join("");
}

function renderRhythm(left, right) {
  const maximum = Math.max(
    ...left.sentenceBins.map((item) => item.count),
    ...right.sentenceBins.map((item) => item.count),
    1,
  );
  elements.sentenceRhythm.innerHTML = `
    <div class="rhythm-groups" role="img" aria-label="文本 A 和文本 B 的句长分布柱状图">
      ${left.sentenceBins
        .map(
          (bin, index) => `
            <div class="rhythm-group">
              <div class="rhythm-bars">
                <i class="rhythm-a" style="height:${(bin.count / maximum) * 100}%" title="文本 A：${bin.count} 句"></i>
                <i class="rhythm-b" style="height:${(right.sentenceBins[index].count / maximum) * 100}%" title="文本 B：${right.sentenceBins[index].count} 句"></i>
              </div>
              <span>${escapeHtml(bin.label)}</span>
            </div>`,
        )
        .join("")}
    </div>`;
}

function chips(items, variant = "") {
  if (!items.length) return '<span class="chip">暂无重复搭配</span>';
  return items
    .map(
      (item) =>
        `<span class="chip ${variant}">${escapeHtml(item.label)} <b>×${item.count}</b></span>`,
    )
    .join("");
}

function renderEchoWords(comparison) {
  elements.sharedWords.innerHTML = comparison.sharedWords.length
    ? comparison.sharedWords
        .map(
          (item) =>
            `<span class="chip">${escapeHtml(item.word)} <b>${item.leftCount}/${item.rightCount}</b></span>`,
        )
        .join("")
    : '<span class="chip">共同内容词较少</span>';
  elements.uniqueA.innerHTML = comparison.uniqueLeft.length
    ? comparison.uniqueLeft
        .map((word) => `<span class="chip">${escapeHtml(word)}</span>`)
        .join("")
    : '<span class="chip">无</span>';
  elements.uniqueB.innerHTML = comparison.uniqueRight.length
    ? comparison.uniqueRight
        .map((word) => `<span class="chip teal">${escapeHtml(word)}</span>`)
        .join("")
    : '<span class="chip">无</span>';
}

function drawRadar(left, right) {
  const canvas = elements.radarCanvas;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const context = canvas.getContext("2d");
  context.scale(dpr, dpr);
  context.clearRect(0, 0, rect.width, rect.height);

  const dimensions = [
    ["词汇", left.scores.lexical, right.scores.lexical],
    ["句式", left.scores.sentence, right.scores.sentence],
    ["衔接", left.scores.cohesion, right.scores.cohesion],
    ["学术", left.scores.academic, right.scores.academic],
    ["可读", left.scores.readability, right.scores.readability],
  ];
  const count = dimensions.length;
  const centerX = rect.width / 2;
  const centerY = rect.height / 2 + 7;
  const radius = Math.min(rect.width * 0.32, rect.height * 0.34);
  const angleStep = (Math.PI * 2) / count;
  const startAngle = -Math.PI / 2;

  context.lineWidth = 1;
  for (let ring = 1; ring <= 4; ring += 1) {
    context.beginPath();
    for (let index = 0; index < count; index += 1) {
      const angle = startAngle + index * angleStep;
      const x = centerX + Math.cos(angle) * radius * (ring / 4);
      const y = centerY + Math.sin(angle) * radius * (ring / 4);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.strokeStyle = ring === 4 ? "rgba(23,35,31,0.35)" : "rgba(23,35,31,0.11)";
    context.stroke();
  }

  for (let index = 0; index < count; index += 1) {
    const angle = startAngle + index * angleStep;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius);
    context.strokeStyle = "rgba(23,35,31,0.1)";
    context.stroke();
  }

  function polygon(values, color, fill) {
    context.beginPath();
    values.forEach((value, index) => {
      const angle = startAngle + index * angleStep;
      const distance = radius * (value / 100);
      const x = centerX + Math.cos(angle) * distance;
      const y = centerY + Math.sin(angle) * distance;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.stroke();
  }

  polygon(
    dimensions.map((item) => item[2]),
    "#267a74",
    "rgba(38,122,116,0.10)",
  );
  polygon(
    dimensions.map((item) => item[1]),
    "#df6948",
    "rgba(223,105,72,0.12)",
  );

  context.font = '11px "Microsoft YaHei UI", "PingFang SC", sans-serif';
  context.fillStyle = "#40504a";
  context.textAlign = "center";
  context.textBaseline = "middle";
  dimensions.forEach(([label], index) => {
    const angle = startAngle + index * angleStep;
    const x = centerX + Math.cos(angle) * (radius + 28);
    const y = centerY + Math.sin(angle) * (radius + 25);
    context.fillText(label, x, y);
  });
}

function renderAnalysis() {
  const left = analyzeText(elements.textA.value, { label: "文本 A" });
  const right = analyzeText(elements.textB.value, { label: "文本 B" });
  const comparison = compareAnalyses(left, right);
  const started = performance.now();
  currentAnalysis = { left, right, comparison, createdAt: new Date() };

  elements.scoreA.textContent = String(left.scores.writing);
  elements.scoreB.textContent = String(right.scores.writing);
  elements.scoreOrbitA.style.setProperty("--score", left.scores.writing);
  elements.scoreOrbitB.style.setProperty("--score", right.scores.writing);
  elements.scoreLabelA.textContent = scoreLabel(left.scores.writing);
  elements.scoreLabelB.textContent = scoreLabel(right.scores.writing);
  elements.scoreCaptionA.textContent = scoreCaption(left);
  elements.scoreCaptionB.textContent = scoreCaption(right);
  elements.similarityValue.textContent = String(comparison.lexicalSimilarity);
  elements.similarityLabel.textContent = `${comparison.summary.similarityLabel} · 内容词频率向量`;
  elements.similarityBar.style.width = `${comparison.lexicalSimilarity}%`;
  elements.overlapValue.textContent = `${comparison.vocabularyOverlap}%`;
  elements.sharedCount.textContent = String(comparison.sharedWords.length);
  elements.resultTimestamp.textContent = `${formatDate(currentAnalysis.createdAt)} · 本地计算`;

  renderMetrics(comparison);
  renderFindings(comparison.suggestions);
  renderWordBars(elements.wordsA, left.topWords, "a");
  renderWordBars(elements.wordsB, right.topWords, "b");
  renderRhythm(left, right);
  elements.collocationsA.innerHTML = chips(left.topCollocations, "");
  elements.collocationsB.innerHTML = chips(right.topCollocations, "teal");
  renderEchoWords(comparison);
  elements.annotatedText.innerHTML = highlightText(left);
  requestAnimationFrame(() => drawRadar(left, right));

  const elapsed = Math.max(1, Math.round(performance.now() - started));
  elements.inlineMessage.textContent = `分析完成：${elapsed} ms · 所有内容均在本地处理`;
  elements.inlineMessage.style.color = "var(--teal-deep)";
}

function invalidateResults() {
  currentAnalysis = null;
  elements.resultTimestamp.textContent = "输入已变化，等待重新分析";
  elements.inlineMessage.textContent = "";
}

function validateInputs() {
  const leftWords = countWords(elements.textA.value);
  const rightWords = countWords(elements.textB.value);
  if (leftWords < 10) {
    return "文本 A 至少需要 10 个英文单词。";
  }
  if (rightWords < 10) {
    return "文本 B 至少需要 10 个英文单词。";
  }
  if (leftWords > 6000 || rightWords > 6000) {
    return "每篇文本请控制在 6000 个英文单词以内。";
  }
  return "";
}

function runAnalysis(options = {}) {
  const error = validateInputs();
  if (error) {
    elements.inlineMessage.textContent = error;
    elements.inlineMessage.style.color = "var(--coral-deep)";
    showToast(error);
    return false;
  }

  elements.analyze.classList.add("is-loading");
  elements.analyze.querySelector("span:first-child").textContent = "正在计算";
  elements.inlineMessage.textContent = "";

  window.setTimeout(() => {
    renderAnalysis();
    elements.analyze.classList.remove("is-loading");
    elements.analyze.querySelector("span:first-child").textContent = "重新生成诊断";
    if (options.scroll) {
      document.querySelector("#results").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, 180);
  return true;
}

function loadTextFile(file, textarea) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const value = String(reader.result || "");
    textarea.value = value.slice(0, 20000);
    updateCounters();
    invalidateResults();
    scheduleSave();
    showToast(`已载入 ${file.name}`);
  });
  reader.addEventListener("error", () => showToast("文件读取失败，请换成 TXT 或 Markdown 文件。"));
  reader.readAsText(file, "utf-8");
}

function clearResults() {
  elements.scoreA.textContent = "0";
  elements.scoreB.textContent = "0";
  elements.scoreOrbitA.style.setProperty("--score", 0);
  elements.scoreOrbitB.style.setProperty("--score", 0);
  elements.scoreLabelA.textContent = "等待分析";
  elements.scoreLabelB.textContent = "等待分析";
  elements.scoreCaptionA.textContent = "综合语言信号";
  elements.scoreCaptionB.textContent = "综合语言信号";
  elements.similarityValue.textContent = "0";
  elements.overlapValue.textContent = "0%";
  elements.sharedCount.textContent = "0";
  elements.similarityBar.style.width = "0";
  elements.resultTimestamp.textContent = "等待分析";
  elements.metricTable.innerHTML = "";
  elements.findingList.innerHTML = "";
  elements.wordsA.innerHTML = "";
  elements.wordsB.innerHTML = "";
  elements.sentenceRhythm.innerHTML = "";
  elements.collocationsA.innerHTML = "";
  elements.collocationsB.innerHTML = "";
  elements.sharedWords.innerHTML = "";
  elements.uniqueA.innerHTML = "";
  elements.uniqueB.innerHTML = "";
  elements.annotatedText.innerHTML = "";
  const canvas = elements.radarCanvas;
  canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
}

function formatFindingsForClipboard() {
  if (!currentAnalysis) return "";
  const { comparison, left, right } = currentAnalysis;
  return [
    "EchoWrite 文本诊断",
    `文本 A：${left.stats.wordCount} 词，词汇丰富度 ${Math.round(left.stats.lexicalDiversity * 100)}%，综合信号 ${left.scores.writing}/100`,
    `文本 B：${right.stats.wordCount} 词，词汇丰富度 ${Math.round(right.stats.lexicalDiversity * 100)}%，综合信号 ${right.scores.writing}/100`,
    `内容词相似度：${comparison.lexicalSimilarity}%`,
    "",
    ...comparison.suggestions.map(
      (item, index) => `${index + 1}. ${item.title}：${item.body}`,
    ),
  ].join("\n");
}

async function copyFindings() {
  if (!currentAnalysis) {
    showToast("请先生成一次诊断。");
    return;
  }
  const text = formatFindingsForClipboard();
  try {
    await navigator.clipboard.writeText(text);
    showToast("诊断结论已复制。");
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    showToast("诊断结论已复制。");
  }
}

function buildReportHtml() {
  if (!currentAnalysis) return "";
  const { left, right, comparison, createdAt } = currentAnalysis;
  const metricRows = comparison.rows
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.label)}</td>
          <td>${escapeHtml(formatMetricValue(row.left, row.suffix))}</td>
          <td>${escapeHtml(formatMetricValue(row.right, row.suffix))}</td>
        </tr>`,
    )
    .join("");
  const findings = comparison.suggestions
    .map(
      (item) => `
        <section>
          <span>${escapeHtml(item.tag)}</span>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.body)}</p>
        </section>`,
    )
    .join("");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>EchoWrite 分析报告</title>
  <style>
    body{max-width:900px;margin:48px auto;padding:0 28px;color:#17231f;background:#f7f3ea;font-family:"Microsoft YaHei UI",sans-serif;line-height:1.7}
    h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:500}
    h1{font-size:44px;line-height:1.05;border-bottom:1px solid #aaa;padding-bottom:24px}
    .meta{color:#59665f;font-size:13px}
    .scores{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin:28px 0}
    .scores div{border:1px solid #aaa;padding:18px;background:#fffdf8}
    .scores strong{display:block;font:42px Georgia,serif}
    table{width:100%;border-collapse:collapse;background:#fffdf8;margin:18px 0 30px}
    th,td{padding:10px 12px;border:1px solid #ccc;text-align:left}
    th{background:#17231f;color:white}
    section{border-top:1px solid #bbb;padding:16px 0}
    section span{font-size:12px;color:#b8482d}
    section h3{margin:8px 0;font-size:22px}
    section p{margin:0;color:#40504a}
    footer{margin-top:40px;padding-top:14px;border-top:1px solid #aaa;color:#59665f;font-size:12px}
  </style>
</head>
<body>
  <p class="meta">ECHOWRITE / 文本对比诊断报告</p>
  <h1>两段文字之间，<br>留下了哪些回声？</h1>
  <p class="meta">生成时间：${escapeHtml(formatDate(createdAt))}</p>
  <div class="scores">
    <div><span>文本 A</span><strong>${left.scores.writing}</strong><small>/100 综合语言信号</small></div>
    <div><span>内容词相似度</span><strong>${comparison.lexicalSimilarity}%</strong><small>${escapeHtml(comparison.summary.similarityLabel)}</small></div>
    <div><span>文本 B</span><strong>${right.scores.writing}</strong><small>/100 综合语言信号</small></div>
  </div>
  <h2>关键指标</h2>
  <table>
    <thead><tr><th>指标</th><th>文本 A</th><th>文本 B</th></tr></thead>
    <tbody>${metricRows}</tbody>
  </table>
  <h2>优先修改建议</h2>
  ${findings}
  <h2>分析方法</h2>
  <p>报告使用确定性统计规则：内容词词频、词汇丰富度、句长方差、Flesch 可读性、连接词密度、学术词比例和余弦相似度。工具不提供语法纠错，也不替代教师评价。</p>
  <footer>EchoWrite · 张家梁 · 语言数据分析课程项目 · 2026</footer>
</body>
</html>`;
}

function downloadReport() {
  if (!currentAnalysis) {
    showToast("请先生成一次诊断。");
    return;
  }
  const html = buildReportHtml();
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `EchoWrite-analysis-report-${stamp}.html`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  showToast("分析报告已导出。");
}

function bindEvents() {
  elements.textA.addEventListener("input", () => {
    updateCounters();
    invalidateResults();
    scheduleSave();
  });
  elements.textB.addEventListener("input", () => {
    updateCounters();
    invalidateResults();
    scheduleSave();
  });
  elements.fileA.addEventListener("change", () => loadTextFile(elements.fileA.files[0], elements.textA));
  elements.fileB.addEventListener("change", () => loadTextFile(elements.fileB.files[0], elements.textB));
  elements.analyze.addEventListener("click", () => runAnalysis({ scroll: true }));
  elements.loadSample.addEventListener("click", () => {
    setSamples();
    runAnalysis({ scroll: true });
  });
  elements.heroDemo.addEventListener("click", () => {
    setSamples();
    runAnalysis({ scroll: true });
  });
  elements.clearAll.addEventListener("click", () => {
    elements.textA.value = "";
    elements.textB.value = "";
    updateCounters();
    clearResults();
    invalidateResults();
    scheduleSave();
    showToast("已清空两篇文本。");
  });
  elements.copyFindings.addEventListener("click", copyFindings);
  elements.downloadReport.addEventListener("click", downloadReport);
  window.addEventListener("resize", () => {
    if (currentAnalysis) drawRadar(currentAnalysis.left, currentAnalysis.right);
  });
}

function initialize() {
  bindEvents();
  if (!restoreTexts()) setSamples();
  updateCounters();
  elements.referenceCount.textContent = `内置词表：${referenceData.stopwordCount} 个停用词，${referenceData.academicWordCount} 个学术词，${referenceData.connectorCount} 个衔接词，${referenceData.hedgeCount} 个模糊限制语。`;
  runAnalysis();
  const captureTarget = new URLSearchParams(window.location.search).get("capture");
  if (captureTarget === "results" || captureTarget === "analyzer" || captureTarget === "method") {
    window.setTimeout(() => {
      document.documentElement.style.scrollBehavior = "auto";
      if (captureTarget === "results") {
        document.querySelector(".hero")?.setAttribute("hidden", "");
        document.querySelector("#analyzer")?.setAttribute("hidden", "");
      }
      if (captureTarget === "analyzer") {
        document.querySelector(".hero")?.setAttribute("hidden", "");
      }
      if (captureTarget === "method") {
        document.querySelector(".hero")?.setAttribute("hidden", "");
        document.querySelector("#analyzer")?.setAttribute("hidden", "");
        document.querySelector("#results")?.setAttribute("hidden", "");
      }
      window.scrollTo(0, 0);
    }, 450);
  }
  if (captureTarget === "debug") {
    const debug = document.createElement("pre");
    debug.id = "layout-debug";
    debug.style.display = "none";
    debug.textContent = JSON.stringify({
      innerWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      heroWidth: document.querySelector(".hero").scrollWidth,
      analyzerWidth: document.querySelector("#analyzer").scrollWidth,
    });
    document.body.append(debug);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize);
} else {
  initialize();
}
