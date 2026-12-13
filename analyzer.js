const STOPWORDS = new Set(`
a about above after again against all also am an and any are as at be because been before being
below between both but by can could did do does doing down during each few for from further had has
have having he her here hers herself him himself his how i if in into is it its itself just me more
most my myself no nor not now of off on once only or other our ours ourselves out over own same she
should so some such than that the their theirs them themselves then there these they this those
through to too under until up very was we were what when where which while who whom why will with
would you your yours yourself yourselves
`.split(/\s+/).filter(Boolean));

const ACADEMIC_WORDS = new Set(`
abstract academy academic access achieve acquire adapt adequate advocate affect alternative analysis
approach assess assume authority benefit challenge circumstance coherent collaborate community complex
component comprehensive concept conclude conduct consequent considerable consistent constitute context
contrast contribute convention core correspond create critical culture data demonstrate derive design
determine develop dimension distinct diverse economic effective element emphasize enable environment
establish evaluate evidence factor feature focus framework function fundamental generate global goal
impact implement implication indicate individual influence innovation institutional interpret involve
issue maintain major method occur perceive perspective phenomenon policy potential principle process
professional promote range reform region require research respond role significant similar strategy
structure theory transform vary
`.split(/\s+/).filter(Boolean));

const CONNECTORS = new Set(`
although besides consequently conversely despite equally finally first furthermore hence however indeed
instead moreover nevertheless nonetheless otherwise similarly since therefore thus whereas while
`.split(/\s+/).filter(Boolean));

const HEDGES = new Set(`
appear assume indicate likely may might perhaps possible potentially seem suggest tend typically usually
`.split(/\s+/).filter(Boolean));

const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const round = (value, digits = 2) => Number(value.toFixed(digits));

export function tokenize(text) {
  return (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) || []).map((word) => word.toLowerCase());
}

export function splitSentences(text) {
  return (text.match(/[^.!?]+[.!?]*/g) || [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => tokenize(sentence).length > 0);
}

export function countSyllables(word) {
  let normalized = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!normalized) return 0;
  if (normalized.length <= 3) return 1;
  normalized = normalized
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "");
  return Math.max(1, (normalized.match(/[aeiouy]{1,2}/g) || []).length);
}

function normalizedDistribution(tokens) {
  const counts = new Map();
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
  const total = tokens.length || 1;
  return new Map([...counts].map(([token, count]) => [token, count / total]));
}

function cosineSimilarity(leftTokens, rightTokens) {
  const left = normalizedDistribution(leftTokens);
  const right = normalizedDistribution(rightTokens);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (const value of left.values()) leftNorm += value * value;
  for (const value of right.values()) rightNorm += value * value;
  for (const [token, value] of left) dot += value * (right.get(token) || 0);
  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

function topCounts(items, limit = 8) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) || 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function sentenceBins(sentences) {
  const bins = [
    { label: "1–10", min: 1, max: 10, count: 0 },
    { label: "11–15", min: 11, max: 15, count: 0 },
    { label: "16–20", min: 16, max: 20, count: 0 },
    { label: "21–25", min: 21, max: 25, count: 0 },
    { label: "26–30", min: 26, max: 30, count: 0 },
    { label: "30+", min: 31, max: Infinity, count: 0 },
  ];
  for (const sentence of sentences) {
    const length = tokenize(sentence).length;
    const bin = bins.find((item) => length >= item.min && length <= item.max);
    if (bin) bin.count += 1;
  }
  return bins;
}

export function analyzeText(text, options = {}) {
  const cleanText = (text || "").replace(/\r\n/g, "\n").trim();
  const rawWords = tokenize(cleanText);
  const sentences = splitSentences(cleanText);
  const contentWords = rawWords.filter((word) => !STOPWORDS.has(word) && word.length > 1);
  const uniqueWords = new Set(rawWords);
  const uniqueContent = new Set(contentWords);
  const sentenceLengths = sentences.map((sentence) => tokenize(sentence).length);
  const totalSentences = Math.max(1, sentenceLengths.length);
  const totalWords = Math.max(1, rawWords.length);
  const averageSentenceLength = sentenceLengths.length
    ? sentenceLengths.reduce((sum, value) => sum + value, 0) / sentenceLengths.length
    : 0;
  const sentenceMean = averageSentenceLength;
  const sentenceVariance = sentenceLengths.length
    ? sentenceLengths.reduce((sum, value) => sum + (value - sentenceMean) ** 2, 0) /
      sentenceLengths.length
    : 0;
  const sentenceCv = sentenceMean ? Math.sqrt(sentenceVariance) / sentenceMean : 0;
  const syllables = rawWords.reduce((sum, word) => sum + countSyllables(word), 0);
  const wordsPerSentence = totalWords / totalSentences;
  const syllablesPerWord = syllables / totalWords;
  const readability = clamp(206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord);
  const gradeLevel = round(0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59, 1);
  const academicCount = contentWords.filter((word) => ACADEMIC_WORDS.has(word)).length;
  const connectorCount = rawWords.filter((word) => CONNECTORS.has(word)).length;
  const hedgeCount = rawWords.filter((word) => HEDGES.has(word)).length;
  const longSentenceCount = sentenceLengths.filter((length) => length >= 25).length;
  const lexicalDiversity = contentWords.length ? uniqueContent.size / contentWords.length : 0;
  const academicRatio = contentWords.length ? academicCount / contentWords.length : 0;
  const connectorRate = totalWords ? (connectorCount / totalWords) * 100 : 0;
  const longSentenceRatio = sentenceLengths.length ? longSentenceCount / totalSentences : 0;
  const lexicalScore = clamp(lexicalDiversity * 185);
  const sentenceScore = clamp(sentenceCv * 170 + (1 - Math.abs(wordsPerSentence - 17) / 25) * 30);
  const cohesionScore = clamp(connectorRate * 22);
  const academicScore = clamp(academicRatio * 680);
  const readabilityScore = clamp(100 - Math.abs(62 - readability) * 1.35);
  const writingScore = Math.round(
    lexicalScore * 0.25 +
      sentenceScore * 0.22 +
      cohesionScore * 0.18 +
      academicScore * 0.2 +
      readabilityScore * 0.15,
  );

  const topWords = topCounts(contentWords, 10).map((item) => ({
    ...item,
    share: contentWords.length ? (item.count / contentWords.length) * 100 : 0,
  }));
  const topCollocations = topCounts(
    contentWords.slice(0, -1).map((word, index) => `${word} ${contentWords[index + 1]}`),
    8,
  );
  const matchedAcademic = [...new Set(contentWords.filter((word) => ACADEMIC_WORDS.has(word)))];
  const matchedConnectors = [...new Set(rawWords.filter((word) => CONNECTORS.has(word)))];
  const longestSentences = sentences
    .map((sentence) => ({ sentence, length: tokenize(sentence).length }))
    .sort((a, b) => b.length - a.length)
    .slice(0, 3);

  const label = options.label || "文本";
  return {
    label,
    text: cleanText,
    rawWords,
    contentWords,
    sentences,
    sentenceLengths,
    sentenceBins: sentenceBins(sentences),
    topWords,
    topCollocations,
    matchedAcademic,
    matchedConnectors,
    longestSentences,
    stats: {
      wordCount: rawWords.length,
      sentenceCount: sentences.length,
      uniqueWords: uniqueWords.size,
      lexicalDiversity: round(lexicalDiversity, 3),
      averageSentenceLength: round(averageSentenceLength, 1),
      averageWordLength: round(
        rawWords.reduce((sum, word) => sum + word.length, 0) / totalWords,
        2,
      ),
      syllablesPerWord: round(syllablesPerWord, 2),
      readability: Math.round(readability),
      gradeLevel,
      academicCount,
      academicRatio: round(academicRatio, 3),
      connectorCount,
      connectorRate: round(connectorRate, 2),
      hedgeCount,
      longSentenceCount,
      longSentenceRatio: round(longSentenceRatio, 3),
    },
    scores: {
      writing: writingScore,
      lexical: Math.round(lexicalScore),
      sentence: Math.round(sentenceScore),
      cohesion: Math.round(cohesionScore),
      academic: Math.round(academicScore),
      readability: Math.round(readabilityScore),
    },
  };
}

function directionWord(value) {
  if (value > 0.02) return "更丰富";
  if (value < -0.02) return "较单一";
  return "接近";
}

export function compareAnalyses(left, right) {
  const leftTokens = left.contentWords;
  const rightTokens = right.contentWords;
  const leftSet = new Set(leftTokens);
  const rightSet = new Set(rightTokens);
  const shared = [...leftSet].filter((word) => rightSet.has(word));
  const union = new Set([...leftSet, ...rightSet]);
  const lexicalSimilarity = Math.round(cosineSimilarity(leftTokens, rightTokens) * 100);
  const vocabularyOverlap = union.size ? Math.round((shared.length / union.size) * 100) : 0;

  const rows = [
    {
      key: "wordCount",
      label: "词数",
      left: left.stats.wordCount,
      right: right.stats.wordCount,
      suffix: "",
    },
    {
      key: "lexicalDiversity",
      label: "词汇丰富度",
      left: Math.round(left.stats.lexicalDiversity * 100),
      right: Math.round(right.stats.lexicalDiversity * 100),
      suffix: "%",
    },
    {
      key: "averageSentenceLength",
      label: "平均句长",
      left: left.stats.averageSentenceLength,
      right: right.stats.averageSentenceLength,
      suffix: " 词",
    },
    {
      key: "readability",
      label: "可读性指数",
      left: left.stats.readability,
      right: right.stats.readability,
      suffix: "",
    },
    {
      key: "academicRatio",
      label: "学术词比例",
      left: Math.round(left.stats.academicRatio * 100),
      right: Math.round(right.stats.academicRatio * 100),
      suffix: "%",
    },
    {
      key: "connectorRate",
      label: "衔接词密度",
      left: left.stats.connectorRate,
      right: right.stats.connectorRate,
      suffix: "/100词",
    },
  ];

  return {
    lexicalSimilarity,
    vocabularyOverlap,
    sharedWords: shared
      .map((word) => ({
        word,
        leftCount: leftTokens.filter((token) => token === word).length,
        rightCount: rightTokens.filter((token) => token === word).length,
      }))
      .sort((a, b) => b.leftCount + b.rightCount - (a.leftCount + a.rightCount))
      .slice(0, 12),
    uniqueLeft: [...leftSet].filter((word) => !rightSet.has(word)).slice(0, 16),
    uniqueRight: [...rightSet].filter((word) => !leftSet.has(word)).slice(0, 16),
    rows,
    suggestions: buildSuggestions(left, right, lexicalSimilarity),
    summary: {
      lexical: directionWord(left.stats.lexicalDiversity - right.stats.lexicalDiversity),
      similarityLabel:
        lexicalSimilarity >= 65 ? "高度相似" : lexicalSimilarity >= 42 ? "部分重合" : "差异明显",
    },
  };
}

function buildSuggestions(left, right, similarity) {
  const suggestions = [];
  const stats = left.stats;

  if (stats.lexicalDiversity + 0.035 < right.stats.lexicalDiversity) {
    suggestions.push({
      tag: "词汇",
      title: "减少重复，让表达更有层次",
      body: `文本 A 的词汇丰富度为 ${Math.round(stats.lexicalDiversity * 100)}%，低于参考文本。优先替换重复的基础词，并加入更具体的动词和名词。`,
    });
  }

  if (stats.averageSentenceLength < 11) {
    suggestions.push({
      tag: "句式",
      title: "句子偏短，可以增加信息连接",
      body: "尝试用从句、分词结构或连接词合并相邻短句，但要保持每句话只有一个清楚的核心观点。",
    });
  } else if (stats.longSentenceRatio > 0.28) {
    suggestions.push({
      tag: "句式",
      title: "长句比例偏高",
      body: `有 ${Math.round(stats.longSentenceRatio * 100)}% 的句子超过 25 词。建议拆分含有多重修饰或转折的长句，让逻辑更清楚。`,
    });
  }

  if (stats.academicRatio + 0.015 < right.stats.academicRatio) {
    suggestions.push({
      tag: "用词",
      title: "增加适度的话题词和专业表达",
      body: "不必堆砌大词，可以优先从参考文本中挑选与主题直接相关的学术词，并确保每个词都与上下文匹配。",
    });
  }

  if (stats.connectorRate + 0.35 < right.stats.connectorRate) {
    suggestions.push({
      tag: "衔接",
      title: "强化段落与句子的逻辑路标",
      body: "补充 however、therefore、moreover 等衔接词时，要对应真实的因果、转折或递进关系，而不是机械插入。",
    });
  }

  if (similarity < 42) {
    suggestions.push({
      tag: "主题",
      title: "检查两篇文本是否真正回应同一问题",
      body: "两篇文本的词汇重合度较低。若参考文本是同题范文，先核对中心论点和论据方向是否一致。",
    });
  }

  if (left.longestSentences[0]?.length >= 30) {
    suggestions.push({
      tag: "可读性",
      title: "优先改写最长的句子",
      body: "下方已标出最长句。逐句寻找主干，再把背景、例子或限定信息拆到独立分句中。",
    });
  }

  if (!suggestions.length) {
    suggestions.push({
      tag: "平衡",
      title: "整体结构较为均衡",
      body: "当前文本在词汇、句式与衔接上较平衡。下一步可对照参考文本检查论证是否充分、例证是否具体。",
    });
  }

  return suggestions.slice(0, 5);
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function highlightText(analysis) {
  const repeated = new Set(analysis.topWords.slice(0, 5).map((item) => item.label));
  const academic = new Set(analysis.matchedAcademic);
  const connectors = new Set(analysis.matchedConnectors);
  const escaped = escapeHtml(analysis.text);
  return escaped.replace(/\b[A-Za-z]+(?:['’][A-Za-z]+)?\b/g, (match) => {
    const normalized = match.toLowerCase();
    if (connectors.has(normalized)) return `<mark class="mark-link">${match}</mark>`;
    if (academic.has(normalized)) return `<mark class="mark-academic">${match}</mark>`;
    if (repeated.has(normalized)) return `<mark class="mark-repeat">${match}</mark>`;
    return match;
  });
}

export function getSamples() {
  return {
    left: `With the rapid development of technology, online learning have become more and more popular among college students. Many people think it is convenient, and as for me, I also agree this view.

First, online learning can save our time. We don't need to go to classroom, so we can study at home. Second, there are many resource on the internet, we can choose what we like. What's more, online learning is more cheaper than traditional class.

However, every coin has two sides. Online learning also have some disadvantage. For example, some students may focus on games and video. In conclusion, we should make good use of online learning and improve ourself.`,
    right: `With the rapid expansion of digital technologies, online learning has become increasingly prevalent among university students. Its convenience is widely recognized: learners can access courses from virtually anywhere, arrange study time flexibly, and draw on a broader range of educational resources.

Nevertheless, the benefits of online education are accompanied by significant challenges. Without effective self-regulation, students may become distracted by entertainment platforms or struggle to maintain sustained concentration. Moreover, although online courses can reduce certain costs, they do not automatically guarantee high-quality learning.

A balanced approach is therefore essential. Students should establish clear goals, manage their time deliberately, use digital tools critically, and retain opportunities for meaningful interaction with teachers and peers.`,
  };
}

export const referenceData = {
  stopwordCount: STOPWORDS.size,
  academicWordCount: ACADEMIC_WORDS.size,
  connectorCount: CONNECTORS.size,
  hedgeCount: HEDGES.size,
};
