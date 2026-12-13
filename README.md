# EchoWrite

> English corpus comparison and writing-style diagnostics in the browser.

**Live site:** <https://deepsleep77-ship-it.github.io/echowrite/>  
**Repository:** <https://github.com/deepsleep77-ship-it/echowrite>

EchoWrite is a small language-data project for comparing two English texts. It helps an English learner move beyond a vague judgement such as “this essay feels weaker” and instead inspect concrete textual evidence: lexical diversity, sentence rhythm, connectors, academic vocabulary, readability, repeated collocations, and topic overlap.

## Features

- Side-by-side analysis of a learner text and a reference text.
- Word count, sentence count, lexical diversity, average word length, and average sentence length.
- Flesch Reading Ease and estimated grade level.
- Content-word frequency and repeated bigram collocations.
- Academic-word coverage, explicit connector density, and hedging language.
- A five-dimension radar profile and sentence-length rhythm chart.
- Shared and unique vocabulary between the two texts.
- Inline highlighting for repeated, academic, and cohesive words in text A.
- Actionable revision notes generated from deterministic thresholds.
- Downloadable standalone HTML analysis report.
- Responsive desktop and mobile layout.
- All analysis happens locally in the browser. No text is uploaded.

## Run locally

No build step is required. Because the application uses ES modules, run it through a local web server instead of opening `index.html` directly.

```bash
cd outputs/echowrite
python -m http.server 8000
```

Open <http://127.0.0.1:8000>.

Alternative:

```bash
npm start
```

## Test

The analyzer is implemented as a dependency-free ES module and has unit tests for tokenization, syllables, metrics, comparisons, highlighting, and HTML escaping.

```bash
npm test
```

If npm is unavailable, run:

```bash
node --test tests/analyzer.test.js
```

## Project structure

```text
echowrite/
├── index.html                  Page structure and content
├── styles.css                 Editorial visual system and responsive layout
├── app.js                     Browser UI, canvas chart, export, local persistence
├── analyzer.js                Text-processing and comparison engine
├── favicon.svg                Project mark
├── package.json               Local scripts and module metadata
├── tests/
│   └── analyzer.test.js       Deterministic analyzer tests
└── README.md
```

## Method

### Content words and lexical diversity

The analyzer lowercases English word forms and removes a compact built-in stopword list. Lexical diversity is calculated as unique content-word types divided by content-word tokens. This is a useful relative signal for short texts, but it changes with text length.

### Readability

Flesch Reading Ease is estimated as:

```text
206.835 − 1.015 × (words / sentences) − 84.6 × (syllables / words)
```

Syllable counts use a conservative English heuristic. The estimate is intended for relative comparison, not formal publishing decisions.

### Collocations

Adjacent content words are counted as bigrams. The tool reports repeated two-word combinations but does not claim that every frequent bigram is a true linguistic collocation.

### Similarity

Each text becomes a normalized content-word frequency vector. Cosine similarity captures how closely the two frequency profiles align. The tool also reports the Jaccard-style overlap of unique content words and lists shared vocabulary.

### Five-dimension profile

The radar chart combines normalized scores for:

1. Lexical range.
2. Sentence rhythm.
3. Explicit cohesion.
4. Academic vocabulary.
5. Readability balance.

These are explanatory heuristics rather than official examination scores.

## Privacy and limitations

- Text processing is local. There is no backend, account, analytics service, or API key.
- The last two texts are stored in `localStorage` so they survive a page refresh.
- The analyzer does not provide a grammar-correctness verdict, plagiarism detection, or an official CET-6 score.
- A low lexical-diversity value on a short text may be a property of the task rather than a writing weakness.
- The revision suggestions should be interpreted together with the assignment, discipline conventions, and teacher feedback.

## Deployment

The site is a static application and can be hosted on GitHub Pages:

1. Create a public repository named `echowrite`.
2. Push the files from this directory to the repository's default branch.
3. In **Settings → Pages**, deploy from the default branch and the repository root.
4. The site is available at `https://deepsleep77-ship-it.github.io/echowrite/`.

## Author

张家梁  
Language Data Analysis course project, 2026.
