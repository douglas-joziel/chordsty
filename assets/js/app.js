const source = document.querySelector("#source");
const editorLines = document.querySelector("#editor-lines");
const activeLineHighlight = document.querySelector("#active-line-highlight");
const editorMeasure = document.querySelector("#editor-measure");
const preview = document.querySelector("#preview");
const importFile = document.querySelector("#import-file");
const statusChords = document.querySelector("#status-chords");
const chordListPopup = document.querySelector("#chord-list-popup");
const documentStatus = document.querySelector("#document-status");
let savedSource = null;
let documentFileName = "Sem arquivo";
let settingsPrefix = "";
let editorHistory = [{ text: "", prefix: "", start: 0, end: 0 }];
let editorHistoryIndex = 0;
let historyInput = false;
let editGroup = null;
let mergeNextEdit = false;

function updateActiveLineHighlight() {
  if (document.activeElement !== source) {
    activeLineHighlight.style.display = "none";
    return;
  }

  const sourceStyle = getComputedStyle(source);
  const lineHeight = parseFloat(sourceStyle.lineHeight);
  editorMeasure.style.left = `${source.offsetLeft}px`;
  editorMeasure.style.top = `${source.offsetTop}px`;
  editorMeasure.style.width = `${source.clientWidth}px`;
  editorMeasure.style.font = sourceStyle.font;
  editorMeasure.style.lineHeight = sourceStyle.lineHeight;
  editorMeasure.style.letterSpacing = sourceStyle.letterSpacing;
  editorMeasure.style.wordSpacing = sourceStyle.wordSpacing;
  editorMeasure.style.textIndent = sourceStyle.textIndent;
  editorMeasure.style.textTransform = sourceStyle.textTransform;
  editorMeasure.style.direction = sourceStyle.direction;
  editorMeasure.style.tabSize = sourceStyle.tabSize;
  editorMeasure.style.whiteSpace = sourceStyle.whiteSpace;
  editorMeasure.style.overflowWrap = sourceStyle.overflowWrap;
  editorMeasure.style.wordBreak = sourceStyle.wordBreak;
  editorMeasure.style.padding = sourceStyle.padding;

  const value = source.value || "\u200b";
  const textNode = document.createTextNode(value);
  editorMeasure.replaceChildren(textNode);
  const measureCaret = (position) => {
    const range = document.createRange();
    range.setStart(textNode, Math.min(position, source.value.length));
    range.collapse(true);
    return range.getBoundingClientRect();
  };
  const start = source.selectionStart;
  const end = source.selectionEnd;
  const startRect = measureCaret(start);
  const firstLineRect = measureCaret(0);
  const measureRect = editorMeasure.getBoundingClientRect();
  if (startRect.top < measureRect.top - 1 || startRect.top > measureRect.bottom + 1) {
    activeLineHighlight.style.display = "none";
    return;
  }

  if (start !== end) {
    const endRect = measureCaret(end);
    if (Math.abs(endRect.top - startRect.top) > lineHeight / 2) {
      activeLineHighlight.style.display = "none";
      return;
    }
  }

  const sourceRect = source.getBoundingClientRect();
  const leadingOffset = firstLineRect.top - measureRect.top - parseFloat(sourceStyle.paddingTop);
  const top = source.offsetTop + startRect.top - sourceRect.top - leadingOffset - source.scrollTop;
  activeLineHighlight.style.top = `${top}px`;
  activeLineHighlight.style.height = `${lineHeight}px`;
  activeLineHighlight.style.display = "block";
}

function settingsFrontMatterMetrics(text) {
  const frontMatter = findInitialSettingsBlock(text);
  if (!frontMatter) {
    return { text: "", lineCount: 0 };
  }
  const separator = text.slice(frontMatter[0].length).match(/^(?:\r?\n){1,2}/);
  const hiddenText = frontMatter[0] + (separator ? separator[0] : "");
  return {
    text: hiddenText,
    lineCount: (hiddenText.match(/\n/g) || []).length
  };
}

function getDocumentText() {
  const separator = settingsPrefix && source.value && !settingsPrefix.endsWith("\n") ? "\n\n" : "";
  return settingsPrefix + separator + source.value;
}

function editorSnapshot() {
  return { text: source.value, prefix: settingsPrefix, start: source.selectionStart, end: source.selectionEnd };
}

function recordEditorChange() {
  const snapshot = editorSnapshot();
  if (mergeNextEdit && editorHistoryIndex === editorHistory.length - 1) {
    editorHistory[editorHistoryIndex] = snapshot;
  } else {
    editorHistory.splice(editorHistoryIndex + 1);
    editorHistory.push(snapshot);
    if (editorHistory.length > 200) editorHistory.shift();
    editorHistoryIndex = editorHistory.length - 1;
  }
  mergeNextEdit = false;
}

function replaceEditorDocument(text) {
  editGroup = null;
  mergeNextEdit = false;
  const previous = editorSnapshot();
  const parts = splitSettingsDocument(text);
  settingsPrefix = parts.prefix;
  source.value = parts.body;
  source.focus();
  source.setSelectionRange(0, 0);
  if (previous.text !== source.value || previous.prefix !== settingsPrefix) {
    editorHistory[editorHistoryIndex] = previous;
    recordEditorChange();
  }
  historyInput = true;
  source.dispatchEvent(new Event("input", { bubbles: true }));
  historyInput = false;
}

function moveEditorHistory(direction, captureCurrent = true) {
  editGroup = null;
  mergeNextEdit = false;
  const next = editorHistoryIndex + direction;
  if (next < 0 || next >= editorHistory.length) {
    if (!captureCurrent) {
      const current = editorHistory[editorHistoryIndex];
      settingsPrefix = current.prefix;
      source.value = current.text;
      source.setSelectionRange(current.start, current.end);
      historyInput = true;
      source.dispatchEvent(new Event("input", { bubbles: true }));
      historyInput = false;
    }
    return;
  }
  if (captureCurrent) editorHistory[editorHistoryIndex] = editorSnapshot();
  editorHistoryIndex = next;
  const snapshot = editorHistory[next];
  settingsPrefix = snapshot.prefix;
  source.value = snapshot.text;
  source.setSelectionRange(snapshot.start, snapshot.end);
  historyInput = true;
  source.dispatchEvent(new Event("input", { bubbles: true }));
  historyInput = false;
}

function setChordListOpen(isOpen) {
  chordListPopup.hidden = !isOpen;
  statusChords.setAttribute("aria-expanded", String(isOpen));
}

statusChords.addEventListener("click", () => {
  setChordListOpen(chordListPopup.hidden);
});
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest(".status-chord-metric")) {
    setChordListOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !chordListPopup.hidden) {
    setChordListOpen(false);
    statusChords.focus();
  }
});
chordListPopup.addEventListener("click", (event) => {
  const entry = event.target instanceof Element ? event.target.closest("[data-chord]") : null;
  if (!entry) return;
  try {
    replaceEditorRange(source.selectionStart, source.selectionEnd, `\\chord{${entry.dataset.chord}}`);
    setChordListOpen(false);
  } catch (failure) {
    console.error("Erro ao inserir acorde:", failure);
    showNotice("Não foi possível inserir o acorde", failure.message);
  }
});

function nextVerseMark(sourceText) {
  const normalized = sourceText.replace(/\r\n/g, "\n");
  const verseCount = Array.from(normalized.matchAll(/^[ \t]*\\verse(?:\[[^\]]*\])?[ \t]*$/gm)).length;
  let ordinal = verseCount + 1;
  let mark = "";
  while (ordinal > 0) {
    ordinal--;
    mark = String.fromCharCode(65 + ordinal % 26) + mark;
    ordinal = Math.floor(ordinal / 26);
  }
  return mark;
}

const insertions = {
  title: { prefix: "\\title{", suffix: "}", line: true },
  description: { prefix: "\\description{", suffix: "}", line: true },
  musiclink: { prefix: "\\musiclink{", suffix: "}", line: true },
  references: { prefix: "\\references{", suffix: "}", line: true },
  keywords: { prefix: "\\keywords{", suffix: "}", line: true },
  verse: { suffix: "\n\\endverse", line: true },
  chorus: { prefix: "\\chorus[REFRÃO]\n", suffix: "\n\\endchorus", line: true },
  extraIntro: { prefix: "\\extra[INTRODUÇÃO]\n", suffix: "\n\\endextra", line: true },
  extraInterlude: { prefix: "\\extra[INTERLÚDIO]\n", suffix: "\n\\endextra", line: true },
  extraBridge: { prefix: "\\extra[PONTE]\n", suffix: "\n\\endextra", line: true },
  extraRehearsal: { prefix: "\\extra[INSTRUÇÕES DE ENSAIO]\n\\nochords\n", suffix: "\n\\endextra", line: true },
  chord: { prefix: "\\chord{", suffix: "}", placeholder: "C" },
  dictionary: { prefix: "\\dictionary[DICIONÁRIO DE ACORDES]\n", suffix: "\n\\enddictionary", line: true },
  observation: { prefix: "\\observation{", suffix: "}", placeholder: "Observação" },
  endingmark: { prefix: "\\endingmark{", suffix: "}", placeholder: "1ª" },
  textbox: { prefix: "\\textbox{", suffix: "}" },
  dynamics: { prefix: "\\dynamics{", suffix: "}" },
  songspace: { prefix: "\\songspace ", suffix: "" },
  newpage: { prefix: "\\newpage", suffix: "", line: true, contentOnNewLine: true },
  vfill: { prefix: "\\vfill", suffix: "", line: true, contentOnNewLine: true },
  extension: { prefix: "\\ext{", suffix: "}{}" },
  dim: { prefix: "\\dim", suffix: "" },
  sh: { prefix: "\\sh", suffix: "" },
  fl: { prefix: "\\fl", suffix: "" },
  dss: { prefix: "\\dss", suffix: "" },
  dfs: { prefix: "\\dfs", suffix: "" },
  singlebar: { prefix: "\\singlebar ", suffix: "" },
  dashedbar: { prefix: "\\dashedbar ", suffix: "" },
  doublebar: { prefix: "\\doublebar ", suffix: "" },
  finalbar: { prefix: "\\finalbar ", suffix: "" },
  specialbar: { prefix: "\\specialbar ", suffix: "" },
  whole: { prefix: "\\whole ", suffix: "" },
  half: { prefix: "\\half ", suffix: "" },
  quarter: { prefix: "\\quarter ", suffix: "" },
  eighth: { prefix: "\\eighth ", suffix: "" },
  sixteenth: { prefix: "\\sixteenth ", suffix: "" },
  thirtysecond: { prefix: "\\thirtysecond ", suffix: "" },
  dot: { prefix: "\\dot ", suffix: "" },
  tie: { prefix: "\\tie{", suffix: "}", placeholder: "\\eighth \\half" },
  dottedtie: { prefix: "\\dottedtie{", suffix: "}", placeholder: "\\eighth \\half" },
  tuplet: { prefix: "\\tuplet{3}{", suffix: "}", placeholder: "\\eighth \\eighth \\eighth" },
  fermata: { prefix: "\\fermata{", suffix: "}", placeholder: "\\half" },
  restwhole: { prefix: "\\restwhole ", suffix: "" },
  resthalf: { prefix: "\\resthalf ", suffix: "" },
  restquarter: { prefix: "\\restquarter ", suffix: "" },
  resteighth: { prefix: "\\resteighth ", suffix: "" },
  restsixteenth: { prefix: "\\restsixteenth ", suffix: "" },
  restthirtysecond: { prefix: "\\restthirtysecond ", suffix: "" },
  tempo: { prefix: "\\bpm{4}{60}", suffix: "", line: true, contentOnNewLine: true },
  meter: { prefix: "\\meter{4}{4} ", suffix: "" },
  transpose: { prefix: "\\transpose{", suffix: "}", placeholder: "0", line: true },
  transposeFlats: { prefix: "\\transpose{", suffix: "}\n\\preferflats", placeholder: "0", line: true },
  transposeSharps: { prefix: "\\transpose{", suffix: "}\n\\prefersharps", placeholder: "0", line: true }
};

function blockContextAt(position) {
  const stack = [];
  let offset = 0;
  for (const line of source.value.split(/\r?\n/)) {
    const lineEnd = offset + line.length;
    if (offset >= position) break;
    const text = line.trim();
    const section = text.match(/^\\(?:verse|chorus|extra)(?:\[[^\]]*\])?$/);
    if (section) {
      stack.push({ type: "section", label: "seção" });
    } else if (/^\\dictionary(?:\[[^\]]*\])?$/.test(text)) {
      stack.push({ type: "dictionary", label: "dicionário de acordes" });
    } else if (/^\\image(?:\[.*\])?$/.test(text)) {
      stack.push({ type: "image", label: "ambiente de imagem" });
    } else if (position >= lineEnd) {
      const endType = text.match(/^\\end(verse|chorus|extra|dictionary|image)$/);
      if (endType) {
        const type = endType[1] === "dictionary"
          ? "dictionary"
          : endType[1] === "verse" || endType[1] === "chorus" || endType[1] === "extra"
            ? "section"
            : "image";
        const index = stack.map((context) => context.type).lastIndexOf(type);
        if (index >= 0) stack.splice(index);
      }
    }
    if (position <= lineEnd) break;
    offset = lineEnd + (source.value.slice(lineEnd).startsWith("\r\n") ? 2 : 1);
  }
  return stack[stack.length - 1] || null;
}

function blockContextInSelection(start, end) {
  if (start === end) return null;
  for (const line of source.value.slice(start, end).split(/\r?\n/)) {
    const text = line.trim();
    if (/^\\(?:verse|chorus|extra)(?:\[[^\]]*\])?$/.test(text)) {
      return { type: "section", label: "seção" };
    }
    if (/^\\dictionary(?:\[[^\]]*\])?$/.test(text)) {
      return { type: "dictionary", label: "dicionário de acordes" };
    }
    if (/^\\image(?:\[.*\])?$/.test(text)) {
      return { type: "image", label: "ambiente de imagem" };
    }
  }
  return null;
}

function inlineCommandAt(start, end) {
  const patterns = [
    { type: "acorde", expression: /\\chord\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g },
    { type: "diagrama", expression: /\\chorddiagram\s*(?:\[[^\[\]]*\]\s*)?\{((?:[^{}]|\{[^{}]*\})*)\}/g },
    { type: "metadado", expression: /\\(title|description|musiclink|references|keywords)\s*\{[^{}]*\}/g }
  ];
  const metadataPhrases = {
    title: "de um título",
    description: "de uma descrição",
    musiclink: "de um link da música",
    references: "das referências",
    keywords: "das palavras-chave"
  };
  for (const { type, expression } of patterns) {
    for (const match of source.value.matchAll(expression)) {
      const matchStart = match.index;
      const matchEnd = matchStart + match[0].length;
      if (start === end
        ? start > matchStart && start < matchEnd
        : start < matchEnd && end > matchStart) {
        return {
          type,
          phrase: type === "metadado" ? metadataPhrases[match[1]] : `de um ${type}`,
          nameStart: type === "metadado" ? null : matchEnd - 1 - match[1].length,
          nameEnd: type === "metadado" ? null : matchEnd - 1
        };
      }
    }
  }
  return null;
}

function insertionContextError(command, start, end) {
  const inlineCommand = inlineCommandAt(start, end);
  const context = blockContextAt(start) || blockContextAt(end) || blockContextInSelection(start, end);
  const symbol = ["dim", "sh", "fl", "dss", "dfs"].includes(command);
  if (symbol || command === "extension") {
    let validNamePosition = false;
    if (inlineCommand && inlineCommand.type !== "metadado" &&
        start >= inlineCommand.nameStart && end <= inlineCommand.nameEnd &&
        !/[\\{}\r\n]/.test(source.value.slice(start, end))) {
      const name = source.value.slice(inlineCommand.nameStart, inlineCommand.nameEnd);
      const nestedCommand = /\\[a-zA-Z]+(?:\{[^{}]*\})*/g;
      validNamePosition = !Array.from(name.matchAll(nestedCommand)).some((match) => {
        const nestedStart = inlineCommand.nameStart + match.index;
        const nestedEnd = nestedStart + match[0].length;
        return start === end
          ? start > nestedStart && start < nestedEnd
          : start < nestedEnd && end > nestedStart;
      });
    }
    if (validNamePosition) return "";
    if (symbol) return "Posicione o cursor dentro do nome de um acorde ou diagrama para inserir este símbolo.";
  }
  if ((command === "newpage" || command === "vfill") &&
      (context || (inlineCommand && ["acorde", "diagrama"].includes(inlineCommand.type)))) {
    return `Posicione o cursor fora de seções, dicionários e imagens para inserir ${
      command === "newpage" ? "uma quebra de página" : "espaço vertical flexível"}.`;
  }
  if (inlineCommand) {
    if (inlineCommand.type === "metadado") {
      const metadataLabels = {
        title: "um título",
        description: "uma descrição",
        musiclink: "um link da música",
        references: "referências",
        keywords: "palavras-chave"
      };
      return `Não é possível inserir ${metadataLabels[command] || "um comando"} dentro ${inlineCommand.phrase}.`;
    }
    return `Posicione o cursor fora do ${inlineCommand.type} para inserir este comando.`;
  }
  const sectionCommands = ["verse", "chorus", "extraIntro", "extraInterlude", "extraBridge", "extraRehearsal"];
  const metadataLabels = {
    title: "um título",
    description: "uma descrição",
    musiclink: "um link da música",
    references: "referências",
    keywords: "palavras-chave"
  };
  if (sectionCommands.includes(command)) {
    if (context?.type === "section") return "Não é possível inserir uma seção dentro de outra seção.";
    if (context?.type === "dictionary") return "Não é possível inserir uma seção dentro de um dicionário de acordes.";
    if (context?.type === "image") return "Não é possível inserir uma seção dentro de um ambiente de imagem.";
  }
  if (command === "dictionary") {
    if (context?.type === "section") return "Não é possível inserir um dicionário dentro de uma seção.";
    if (context?.type === "dictionary") return "Não é possível inserir um dicionário dentro de outro dicionário.";
    if (context?.type === "image") return "Não é possível inserir um dicionário dentro de um ambiente de imagem.";
  }
  if (metadataLabels[command]) {
    if (context?.type === "section") return `Não é possível inserir ${metadataLabels[command]} dentro de uma seção.`;
    if (context?.type === "dictionary") return `Não é possível inserir ${metadataLabels[command]} dentro de um dicionário de acordes.`;
    if (context?.type === "image") return `Não é possível inserir ${metadataLabels[command]} dentro de um ambiente de imagem.`;
  }
  if ((command === "chord" || command === "chorddiagram-chord") && context?.type === "dictionary") {
    return "Use a opção Diagrama para adicionar acordes ao dicionário.";
  }
  return "";
}

function insertCommand(command) {
  const insertionSpec = insertions[command];
  const { suffix, placeholder = "", line = false, contentOnNewLine = false } = insertionSpec;
  const start = source.selectionStart;
  const end = source.selectionEnd;
  const selected = source.value.slice(start, end);
  let prefix = command === "verse"
    ? `\\verse[${nextVerseMark(source.value)}]\n`
    : insertionSpec.prefix;
  if (["dim", "sh", "fl", "dss", "dfs"].includes(command) &&
      /[a-zA-Z]/.test((selected || source.value.slice(end))[0] || "")) {
    prefix += " ";
  }
  const contextError = insertionContextError(command, start, end);
  if (contextError) {
    showNotice("Local inválido", contextError);
    return;
  }
  if (["title", "description", "musiclink", "chord", "chorddiagram", "observation", "endingmark", "textbox", "dynamics", "tie", "dottedtie", "tuplet", "fermata", "transpose", "transposeFlats", "transposeSharps"].includes(command) && selected.includes("\n")) {
    showNotice("Seleção inválida", "Selecione apenas uma linha para inserir este comando.");
    return;
  }
  const before = line && start > 0 && source.value[start - 1] !== "\n" ? "\n" : "";
  const after = line && end < source.value.length && source.value[end] !== "\n" ? "\n" : "";
  const content = selected || placeholder;
  const separator = contentOnNewLine && content ? "\n" : "";
  const ending = suffix.startsWith("\n") && content.endsWith("\n") ? suffix.slice(1) : suffix;
  const insertion = before + prefix + separator + content + ending + after;
  source.focus();
  source.setSelectionRange(start, end);
  // insertText preserves the textarea's native undo history.
  if (!document.execCommand("insertText", false, insertion)) {
    showNotice("Não foi possível inserir o comando", "O editor não aceitou o comando.");
    return;
  }
  const selectionStart = start + before.length + prefix.length + separator.length;
  source.setSelectionRange(selectionStart, selectionStart + content.length);
  updateActiveLineHighlight();
}

const diagramDialog = document.querySelector("#diagram-dialog");
const diagramForm = document.querySelector("#diagram-form");
const diagramNameInput = document.querySelector("#diagram-name");
const diagramInstrumentSelect = document.querySelector("#diagram-instrument");
const diagramEditorContainer = document.querySelector(".diagram-editor-container");
const diagramFretboard = document.querySelector("#diagram-fretboard");
const diagramOpenRow = document.querySelector("#diagram-open-row");
const diagramStringLabels = document.querySelector("#diagram-string-labels");
const diagramNoteFields = document.querySelector("#diagram-note-fields");
const diagramError = document.querySelector("#diagram-error");
const diagramTunings = {
  violao: [
    { ordinal: "6ª", openNote: "E", pitch: 4 },
    { ordinal: "5ª", openNote: "A", pitch: 9 },
    { ordinal: "4ª", openNote: "D", pitch: 2 },
    { ordinal: "3ª", openNote: "G", pitch: 7 },
    { ordinal: "2ª", openNote: "B", pitch: 11 },
    { ordinal: "1ª", openNote: "E", pitch: 4 }
  ],
  cavaco: [
    { ordinal: "4ª", openNote: "D", pitch: 2 },
    { ordinal: "3ª", openNote: "G", pitch: 7 },
    { ordinal: "2ª", openNote: "B", pitch: 11 },
    { ordinal: "1ª", openNote: "D", pitch: 2 }
  ],
  ukulele: [
    { ordinal: "4ª", openNote: "G", pitch: 7 },
    { ordinal: "3ª", openNote: "C", pitch: 0 },
    { ordinal: "2ª", openNote: "E", pitch: 4 },
    { ordinal: "1ª", openNote: "A", pitch: 9 }
  ]
};
const diagramInstrumentNames = { violao: "guitar", cavaco: "cavaco", ukulele: "ukulele" };
const diagramInstrumentTypes = { guitar: "violao", cavaco: "cavaco", ukulele: "ukulele" };
let diagramStrings = diagramTunings.violao;
const diagramChromaticNotes = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const diagramState = {
  frets: [], notes: [], automaticNotes: [], barreFret: 0,
  barreStart: diagramStrings.length, barreEnd: 1, capo: 0,
  instrumentType: "violao", fretCount: 4, capoNumbering: "arabic"
};
const diagramOpenButtons = [];
const diagramNoteInputs = [];
const diagramCellButtons = [];
const diagramFretRows = new Map();
const diagramCapoSelect = document.createElement("select");
const diagramCapoLabel = document.createElement("label");
diagramCapoLabel.className = "diagram-editor-capo";
diagramCapoLabel.append(document.createTextNode("Capo"));
diagramCapoSelect.id = "diagram-capo";
diagramCapoSelect.setAttribute("aria-label", "Casa do capo");
diagramCapoSelect.addEventListener("change", () => {
  diagramState.capo = Number(diagramCapoSelect.value) || 0;
  diagramStrings.forEach((string, index) => {
    if (diagramState.automaticNotes[index]) updateDiagramNote(index);
  });
  renderDiagramEditor();
});
diagramCapoLabel.append(diagramCapoSelect);
let diagramSelection = { start: 0, end: 0 };
let diagramPointer = null;
let diagramInsertionMode = "diagram";

function diagramChordSpellings(name) {
  const root = name.trim().match(rootPattern);
  if (!root) return null;
  const letters = "CDEFGAB";
  const rootIndex = letters.indexOf(root[1]);
  const rootPitch = (notePitches[root[1]] + accidentalOffsets[root[2] || ""] + 12) % 12;
  const suffix = name.trim().slice(noteMatchLength(name.trim(), root))
    .replace(/\\ext\{([^{}]*)\}\{([^{}]*)\}/g, " $1 $2 ")
    .replace(/\\(dim|maj)(?![a-zA-Z]) ?/g,
      (_, symbol) => symbol === "dim" ? "dim" : "maj");
  const chordSuffix = suffix.split("/")[0];
  const minor = /^(?:m(?!aj)|min|dim|°|ø|-)/i.test(chordSuffix) &&
    !/^(?:M(?!aj)|maj)/.test(chordSuffix);
  const intervals = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const majorIntervals = [0, 2, 4, 5, 7, 9, 11];
  const spellings = new Map();
  const accidentalText = (offset) => offset === 2 ? "x" : offset > 0 ? "#".repeat(offset) : "b".repeat(-offset);
  function addDegree(degree, interval) {
    const step = (degree - 1) % 7;
    const letter = letters[(rootIndex + step) % 7];
    const pitch = (rootPitch + interval + 24) % 12;
    const offset = (pitch - notePitches[letter] + 18) % 12 - 6;
    spellings.set(pitch, letter + accidentalText(offset));
  }
  intervals.forEach((interval, step) => addDegree(step + 1, interval));

  const diminished = /^(?:dim|°|ø)/i.test(chordSuffix);
  if (diminished || /^(?:m|min)7(?:b|♭)5/i.test(chordSuffix)) addDegree(5, 6);
  if (/^(?:aug|\+)/i.test(chordSuffix)) addDegree(5, 8);
  const hasSeventh = /^(?:m(?!aj)|min|maj|M|dim|aug|°|ø|\+|-)?(?:7|9|11|13)(?!\d)/i.test(chordSuffix) ||
    /^(?:m|min)(?:(?:maj|M)7|\((?:maj|M)7\))/.test(chordSuffix);
  const majorSeventh = /^(?:maj|M)(?:7|9|11|13)/.test(chordSuffix) ||
    /^(?:m(?!aj)|min)?(?:7|9|11|13)(?:M|maj)/.test(chordSuffix) ||
    /^(?:m|min)(?:(?:maj|M)7|\((?:maj|M)7\))/.test(chordSuffix);
  if (hasSeventh) addDegree(7, majorSeventh ? 11 : diminished && !/^ø/.test(chordSuffix) ? 9 : 10);
  if (/(?:^|[^#b♯♭\d])(?:add)?(?:6|13)(?!\d)/i.test(chordSuffix)) addDegree(6, 9);

  const alterations = /(bb|##|♭♭|♯♯|\\dss|\\dfs|\\sh|\\fl|#|b|x|♯|♭|𝄪|𝄫)(13|11|9|7|6|5|4|3|2)(?!\d)/gu;
  for (const match of chordSuffix.matchAll(alterations)) {
    const alteration = match[1] === "##" ? 2 : accidentalOffsets[match[1]];
    const degree = Number(match[2]);
    addDegree(degree, majorIntervals[(degree - 1) % 7] + alteration);
  }
  const bass = suffix.match(new RegExp(`/\\s*${notePattern}`, "u"));
  if (bass) {
    const pitch = (notePitches[bass[1]] + accidentalOffsets[bass[2] || ""] + 12) % 12;
    const offset = accidentalOffsets[bass[2] || ""];
    spellings.set(pitch, bass[1] + accidentalText(offset));
  }
  return spellings;
}

function calculateDiagramNote(stringIndex) {
  const fret = diagramState.frets[stringIndex];
  if (fret < 0) return "X";
  const pitch = (diagramStrings[stringIndex].pitch + fret + diagramState.capo) % 12;
  const spellings = diagramChordSpellings(diagramNameInput.value);
  return spellings?.get(pitch) ?? diagramChromaticNotes[pitch];
}

function formatCapoNumber(capo, numbering) {
  if (numbering === "ordinal") return `${capo}ª`;
  if (numbering === "roman") {
    return ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][capo - 1];
  }
  return String(capo);
}

function updateDiagramCapoOptions(numbering) {
  diagramCapoSelect.replaceChildren();
  const noCapo = document.createElement("option");
  noCapo.value = "";
  noCapo.textContent = "—";
  diagramCapoSelect.append(noCapo);
  for (let capo = 1; capo <= 12; capo++) {
    const option = document.createElement("option");
    option.value = String(capo);
    option.textContent = formatCapoNumber(capo, numbering);
    diagramCapoSelect.append(option);
  }
  diagramCapoSelect.value = "";
  diagramState.capo = 0;
}

function updateDiagramNote(stringIndex) {
  diagramState.automaticNotes[stringIndex] = true;
  diagramState.notes[stringIndex] = calculateDiagramNote(stringIndex);
  diagramNoteInputs[stringIndex].value = diagramState.notes[stringIndex];
}

function renderDiagramEditor() {
  diagramStrings.forEach((string, stringIndex) => {
    const fret = diagramState.frets[stringIndex];
    const openButton = diagramOpenButtons[stringIndex];
    openButton.textContent = fret < 0 ? "X" : fret === 0 ? "O" : "";
    openButton.setAttribute("aria-label", `${string.ordinal} corda: ${fret < 0 ? "abafada" : fret === 0 ? "solta" : `casa ${fret}`}`);
    openButton.setAttribute("aria-pressed", String(fret < 0));
    diagramNoteInputs[stringIndex].value = diagramState.notes[stringIndex];
    diagramCellButtons[stringIndex].forEach(({ button, fret: cellFret }) => {
      button.setAttribute("aria-pressed", String(fret === cellFret));
      button.setAttribute("aria-label", `${string.ordinal} corda, casa ${cellFret}${fret === cellFret ? ", posição selecionada" : ""}`);
    });
  });

  diagramFretRows.forEach((row) => {
    row.querySelector(".diagram-editor-barre-indicator")?.remove();
  });
  const previewEnd = diagramPointer?.endIndex;
  const preview = previewEnd !== null && previewEnd !== undefined && previewEnd !== diagramPointer.stringIndex;
  const barreFret = preview ? diagramPointer.fret : diagramState.barreFret;
  const stringCount = diagramStrings.length;
  const barreStart = preview ? stringCount - Math.min(diagramPointer.stringIndex, previewEnd) : diagramState.barreStart;
  const barreEnd = preview ? stringCount - Math.max(diagramPointer.stringIndex, previewEnd) : diagramState.barreEnd;
  if (barreFret > 0) {
    const row = diagramFretRows.get(barreFret);
    if (row) {
      const indicator = document.createElement("span");
      indicator.className = "diagram-editor-barre-indicator";
      indicator.setAttribute("aria-hidden", "true");
      indicator.style.gridColumn = `${stringCount + 2 - barreStart} / ${stringCount + 3 - barreEnd}`;
      row.append(indicator);
    }
  }
}

function placeDiagramPosition(stringIndex, fret) {
  const stringCount = diagramStrings.length;
  diagramState.frets[stringIndex] = diagramState.frets[stringIndex] === fret ? -1 : fret;
  if (diagramState.barreFret && stringIndex >= stringCount - diagramState.barreStart &&
      stringIndex <= stringCount - diagramState.barreEnd && diagramState.frets[stringIndex] < diagramState.barreFret) {
    diagramState.barreFret = 0;
  }
  updateDiagramNote(stringIndex);
  renderDiagramEditor();
}

function placeDiagramBarre(firstIndex, lastIndex, fret) {
  const start = Math.min(firstIndex, lastIndex);
  const end = Math.max(firstIndex, lastIndex);
  diagramState.barreFret = fret;
  diagramState.barreStart = diagramStrings.length - start;
  diagramState.barreEnd = diagramStrings.length - end;
  for (let index = start; index <= end; index++) {
    if (diagramState.frets[index] < fret) {
      diagramState.frets[index] = fret;
      updateDiagramNote(index);
    }
  }
  renderDiagramEditor();
}

function diagramPointerTarget(event, fret) {
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".diagram-editor-cell");
  return target && diagramFretboard.contains(target) && Number(target.dataset.fret) === fret
    ? Number(target.dataset.stringIndex)
    : null;
}

function toggleDiagramString(stringIndex) {
  const stringCount = diagramStrings.length;
  diagramState.frets[stringIndex] = diagramState.frets[stringIndex] < 0 ? 0 : -1;
  if (diagramState.barreFret && stringIndex >= stringCount - diagramState.barreStart &&
      stringIndex <= stringCount - diagramState.barreEnd) {
    diagramState.barreFret = 0;
  }
  updateDiagramNote(stringIndex);
  renderDiagramEditor();
}

function buildDiagramEditor(instrumentType) {
  const instrumentLabels = { violao: "violão", cavaco: "cavaco", ukulele: "ukulele" };
  diagramStrings = diagramTunings[instrumentType];
  diagramDialog.style.setProperty("--diagram-string-count", String(diagramStrings.length));
  diagramEditorContainer.setAttribute(
    "aria-label",
    `Braço do ${instrumentLabels[instrumentType]}; cordas da ${diagramStrings.length}ª à 1ª`
  );
  diagramStringLabels.replaceChildren();
  diagramOpenRow.replaceChildren();
  diagramNoteFields.replaceChildren();
  diagramCellButtons.length = 0;
  diagramOpenButtons.length = 0;
  diagramNoteInputs.length = 0;

  const stringAxis = document.createElement("span");
  stringAxis.className = "diagram-editor-axis-label";
  stringAxis.textContent = "Corda";
  diagramStringLabels.append(stringAxis);

  const openAxis = document.createElement("span");
  openAxis.className = "diagram-editor-axis-label";
  openAxis.textContent = "Tocar";
  diagramOpenRow.append(openAxis);
  const noteFieldsSpacer = document.createElement("span");
  noteFieldsSpacer.setAttribute("aria-hidden", "true");
  diagramNoteFields.append(noteFieldsSpacer);

  diagramStrings.forEach((string, stringIndex) => {
    diagramCellButtons.push([]);
    const heading = document.createElement("span");
    heading.className = "diagram-editor-string";
    const ordinal = document.createElement("span");
    ordinal.textContent = string.ordinal;
    const tuning = document.createElement("strong");
    tuning.textContent = string.openNote;
    heading.append(ordinal, tuning);
    diagramStringLabels.append(heading);

    const openButton = document.createElement("button");
    openButton.className = "diagram-editor-open-button";
    openButton.type = "button";
    openButton.addEventListener("click", () => toggleDiagramString(stringIndex));
    diagramOpenButtons.push(openButton);
    diagramOpenRow.append(openButton);

    const noteLabel = document.createElement("label");
    noteLabel.className = "diagram-note-field";
    const noteInput = document.createElement("input");
    noteInput.type = "text";
    noteInput.maxLength = 6;
    noteInput.setAttribute("aria-label", `Nota da corda ${string.ordinal}`);
    noteInput.addEventListener("input", () => {
      diagramState.automaticNotes[stringIndex] = false;
      diagramState.notes[stringIndex] = noteInput.value.trim();
    });
    noteLabel.append(noteInput);
    diagramNoteInputs.push(noteInput);
    diagramNoteFields.append(noteLabel);
  });
  const noteFieldsEndSpacer = document.createElement("span");
  noteFieldsEndSpacer.setAttribute("aria-hidden", "true");
  diagramNoteFields.append(noteFieldsEndSpacer);
}

function buildDiagramFrets(count) {
  diagramFretboard.replaceChildren();
  diagramFretRows.clear();
  diagramCellButtons.forEach((buttons) => { buttons.length = 0; });

  for (let fret = 1; fret <= count; fret++) {
    const row = document.createElement("div");
    row.className = "diagram-editor-fret-row";
    row.dataset.fret = String(fret);
    const label = document.createElement("span");
    label.className = "diagram-editor-fret-number";
    label.textContent = String(fret);
    row.append(label);
    diagramFretRows.set(fret, row);

    diagramStrings.forEach((string, stringIndex) => {
      const button = document.createElement("button");
      button.className = "diagram-editor-cell";
      button.type = "button";
      button.style.gridColumn = String(stringIndex + 2);
      button.dataset.stringIndex = String(stringIndex);
      button.dataset.fret = String(fret);
      button.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        diagramPointer = { id: event.pointerId, stringIndex, fret, endIndex: null };
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener("pointermove", (event) => {
        if (!diagramPointer || event.pointerId !== diagramPointer.id) return;
        const endIndex = diagramPointerTarget(event, diagramPointer.fret);
        if (endIndex === diagramPointer.endIndex) return;
        diagramPointer.endIndex = endIndex;
        renderDiagramEditor();
      });
      button.addEventListener("pointerup", (event) => {
        if (!diagramPointer || event.pointerId !== diagramPointer.id) return;
        const start = diagramPointer;
        const endIndex = diagramPointerTarget(event, start.fret);
        diagramPointer = null;
        if (endIndex === null) {
          renderDiagramEditor();
          return;
        }
        if (endIndex === start.stringIndex) placeDiagramPosition(start.stringIndex, start.fret);
        else placeDiagramBarre(start.stringIndex, endIndex, start.fret);
      });
      const cancelPointer = (event) => {
        if (!diagramPointer || event.pointerId !== diagramPointer.id) return;
        diagramPointer = null;
        renderDiagramEditor();
      };
      button.addEventListener("pointercancel", cancelPointer);
      button.addEventListener("lostpointercapture", cancelPointer);
      button.addEventListener("click", (event) => {
        if (event.detail === 0) placeDiagramPosition(stringIndex, fret);
      });
      diagramCellButtons[stringIndex].push({ button, fret });
      row.append(button);
    });
    if (fret === 1) {
      diagramCapoLabel.style.gridColumn = String(diagramStrings.length + 2);
      row.append(diagramCapoLabel);
    }
    diagramFretboard.append(row);
  }
}

function resetDiagramEditor(name, fretCount, capoNumbering, instrumentType = "violao") {
  diagramState.instrumentType = instrumentType;
  diagramState.fretCount = fretCount;
  diagramState.capoNumbering = capoNumbering;
  diagramInstrumentSelect.value = instrumentType;
  buildDiagramEditor(instrumentType);
  buildDiagramFrets(fretCount);
  diagramState.frets = Array(diagramStrings.length).fill(-1);
  diagramState.notes = Array(diagramStrings.length).fill("X");
  diagramState.automaticNotes = Array(diagramStrings.length).fill(true);
  diagramState.barreFret = 0;
  diagramState.barreStart = diagramStrings.length;
  diagramState.barreEnd = 1;
  updateDiagramCapoOptions(capoNumbering);
  diagramPointer = null;
  diagramNameInput.value = name || "C";
  diagramError.hidden = true;
  diagramError.textContent = "";
  renderDiagramEditor();
}

diagramInstrumentSelect.addEventListener("change", async () => {
  const instrumentType = diagramInstrumentSelect.value;
  if (instrumentType === diagramState.instrumentType) return;
  const hasDiagramChanges = diagramState.frets.some((fret) => fret !== -1) ||
    diagramState.automaticNotes.some((automatic) => !automatic) ||
    diagramState.barreFret > 0 || diagramState.capo > 0;
  const accepted = !hasDiagramChanges || await window.showConfirm(
    "Trocar instrumento",
    "Trocar o instrumento apagará as posições, pestana, capo e notas editadas. Deseja continuar?"
  );
  if (!accepted) {
    diagramInstrumentSelect.value = diagramState.instrumentType;
    return;
  }
  resetDiagramEditor(
    diagramNameInput.value,
    diagramState.fretCount,
    diagramState.capoNumbering,
    instrumentType
  );
});

function openDiagramDialog(mode = "diagram") {
  const start = source.selectionStart;
  const end = source.selectionEnd;
  const selected = source.value.slice(start, end);
  const contextError = insertionContextError(
    mode === "chord-and-diagram" ? "chorddiagram-chord" : "chorddiagram",
    start,
    end
  );
  if (contextError) {
    showNotice("Local inválido", contextError);
    return;
  }
  if (selected.includes("\n")) {
    showNotice("Seleção inválida", "Selecione apenas uma linha para inserir este comando.");
    return;
  }
  const settings = readScoreSettings(getDocumentText());
  if (settings.error) {
    showNotice("Não foi possível abrir as configurações", settings.error);
    return;
  }
  diagramInsertionMode = mode;
  diagramSelection = { start, end };
  resetDiagramEditor(
    selected.trim(),
    settings.settings.fretCount,
    settings.settings.capoNumbering,
    settings.settings.instrumentType
  );
  const submitButton = diagramForm.querySelector('button[type="submit"]');
  const submitLabel = mode === "chord-and-diagram" ? "Inserir acorde e diagrama" : "Inserir diagrama";
  submitButton.setAttribute("aria-label", submitLabel);
  diagramDialog.showModal();
  diagramNameInput.focus();
  diagramNameInput.select();
}

function validateDiagramName(name) {
  if (!name) return "Informe o nome do acorde.";
  const remaining = name.replace(/\\ext\{[^{}]*\}\{[^{}]*\}/g, "");
  if (/\\ext\b/.test(remaining)) {
    return "Confira a sintaxe de \\ext{superior}{inferior}.";
  }
  let depth = 0;
  for (const character of name) {
    if (character === "{") depth++;
    if (character === "}") depth--;
    if (depth < 0 || depth > 1) return "Confira as chaves do nome do acorde.";
  }
  return depth === 0 ? "" : "Confira as chaves do nome do acorde.";
}

function insertTextAtRange(start, end, text) {
  source.focus();
  source.setSelectionRange(start, end);
  const inserted = document.execCommand("insertText", false, text);
  if (inserted) requestAnimationFrame(updateActiveLineHighlight);
  return inserted;
}

function diagramDictionaryInsertion(sourceText, command) {
  const newline = sourceText.includes("\r\n") ? "\r\n" : "\n";
  const lines = sourceText.split("\n");
  let inDictionary = false;
  let offset = 0;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, "").trim();
    if (!inDictionary) {
      if (/^\\dictionary(?:\[[^\]]*\])?$/.test(line)) inDictionary = true;
    } else if (line === "\\enddictionary") {
      return { start: offset, text: `${command}${newline}` };
    }
    offset += rawLine.length + 1;
  }
  if (inDictionary) {
    return { error: "O ambiente do dicionário existente não tem um comando de encerramento." };
  }
  const trailingNewlines = sourceText.match(/(?:\r?\n)+$/);
  const trailingNewlineCount = trailingNewlines
    ? trailingNewlines[0].match(/\r?\n/g).length
    : 0;
  const before = sourceText
    ? newline.repeat(Math.max(0, 2 - trailingNewlineCount))
    : "";
  return {
    start: sourceText.length,
    text: `${before}\\dictionary[DICIONÁRIO DE ACORDES]${newline}${command}${newline}\\enddictionary`
  };
}

function insertDiagramAndChord(command, name) {
  const { start, end } = diagramSelection;
  const chord = `\\chord{${name}}`;
  if (!insertTextAtRange(start, end, chord)) {
    return { error: "Não foi possível inserir o acorde no editor." };
  }
  const insertion = diagramDictionaryInsertion(source.value, command);
  if (insertion.error) return insertion;
  if (!insertTextAtRange(insertion.start, insertion.start, insertion.text)) {
    return { error: "Não foi possível adicionar o diagrama ao dicionário." };
  }
  const shift = insertion.start <= start ? insertion.text.length : 0;
  const caret = start + chord.length + shift;
  source.setSelectionRange(caret, caret);
  updateActiveLineHighlight();
  return { error: "" };
}

function insertDiagramAtSelection(command) {
  const { start, end } = diagramSelection;
  const before = start > 0 && source.value[start - 1] !== "\n" ? "\n" : "";
  const after = end < source.value.length && source.value[end] !== "\n" ? "\n" : "";
  if (!insertTextAtRange(start, end, before + command + after)) return false;
  const caret = start + before.length + command.length;
  source.setSelectionRange(caret, caret);
  updateActiveLineHighlight();
  return true;
}

diagramNameInput.addEventListener("input", () => {
  diagramStrings.forEach((string, index) => {
    if (diagramState.automaticNotes[index]) updateDiagramNote(index);
  });
  renderDiagramEditor();
});
document.querySelector("#diagram-cancel").addEventListener("click", () => diagramDialog.close());
diagramForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = diagramNameInput.value.trim();
  const nameError = validateDiagramName(name);
  if (nameError) {
    diagramError.textContent = nameError;
    diagramError.hidden = false;
    diagramNameInput.focus();
    return;
  }
  const notes = diagramNoteInputs.map((input) => input.value.trim());
  if (notes.some((note) => !note || /[{},\r\n]/.test(note))) {
    diagramError.textContent = "Informe uma nota válida para cada corda.";
    diagramError.hidden = false;
    return;
  }
  const options = `instrument=${diagramInstrumentNames[diagramState.instrumentType]},frets={${diagramState.frets.join(",")}},notes={${notes.join(",")}}`;
  const barre = diagramState.barreFret
    ? `,barrefret=${diagramState.barreFret},barrestartstring=${diagramState.barreStart}` +
      (diagramState.barreEnd === 1 ? "" : `,barreendstring=${diagramState.barreEnd}`)
    : "";
  const capo = diagramState.capo ? `,capo=${diagramState.capo}` : "";
  const command = `\\chorddiagram[${options}${barre}${capo}]{${name}}`;
  if (diagramInsertionMode === "chord-and-diagram") {
    diagramDialog.close();
    const result = insertDiagramAndChord(command, name);
    if (result.error) {
      diagramDialog.showModal();
      diagramError.textContent = result.error;
      diagramError.hidden = false;
      return;
    }
    return;
  }
  diagramDialog.close();
  if (!insertDiagramAtSelection(command)) {
    diagramDialog.showModal();
    diagramError.textContent = "Não foi possível inserir o diagrama no editor.";
    diagramError.hidden = false;
  }
});

function closeToolMenu(menu) {
  menu.open = false;
  menu.querySelectorAll(".tool-submenu[open]").forEach((submenu) => {
    submenu.open = false;
  });
}

function toggleComments() {
  const text = source.value;
  const start = source.selectionStart;
  const end = source.selectionEnd;
  const direction = source.selectionDirection;
  const firstLineStart = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const lastPosition = start === end ? end : end - 1;
  const nextNewline = text.indexOf("\n", lastPosition);
  const lastLineEnd = nextNewline < 0 ? text.length : nextNewline;
  const edits = [];
  let lineStart = firstLineStart;
  const replacement = text.slice(firstLineStart, lastLineEnd).split("\n").map((line) => {
    const comment = line.match(/^([ \t]*)%( ?)/);
    let result;
    if (comment) {
      const position = lineStart + comment[1].length;
      const length = 1 + comment[2].length;
      edits.push({ position, removed: length, inserted: 0 });
      result = line.slice(0, comment[1].length) + line.slice(comment[1].length + length);
    } else {
      edits.push({ position: lineStart, removed: 0, inserted: 2 });
      result = `% ${line}`;
    }
    lineStart += line.length + 1;
    return result;
  }).join("\n");
  const mapPosition = (position) => edits.reduce((mapped, edit) =>
    mapped + (edit.removed
      ? -Math.min(edit.removed, Math.max(0, position - edit.position))
      : position >= edit.position ? edit.inserted : 0), position);

  const previous = editorSnapshot();
  editGroup = null;
  mergeNextEdit = false;
  historyInput = true;
  try {
    replaceEditorRange(firstLineStart, lastLineEnd, replacement);
  } catch (failure) {
    console.error("Erro ao alterar comentários:", failure);
    showNotice("Não foi possível alterar o comentário", failure.message);
    return;
  } finally {
    historyInput = false;
  }
  source.setSelectionRange(mapPosition(start), mapPosition(end), direction);
  editorHistory[editorHistoryIndex] = previous;
  recordEditorChange();
  updateActiveLineHighlight();
}

document.querySelectorAll("[data-insert]").forEach((button) => {
  button.addEventListener("click", () => {
    const menu = button.closest(".tool-menu");
    if (menu) closeToolMenu(menu);
    if (button.dataset.insert === "comment") {
      toggleComments();
      return;
    }
    if (button.dataset.insert === "chorddiagram") {
      openDiagramDialog();
      return;
    }
    if (button.dataset.insert === "chorddiagram-chord") {
      openDiagramDialog("chord-and-diagram");
      return;
    }
    insertCommand(button.dataset.insert);
  });
});

document.addEventListener("click", (event) => {
  document.querySelectorAll(".tool-menu[open]").forEach((menu) => {
    if (!menu.contains(event.target)) {
      closeToolMenu(menu);
    } else {
      menu.querySelectorAll(".tool-submenu[open]").forEach((submenu) => {
        if (!submenu.contains(event.target)) submenu.open = false;
      });
    }
  });
});

document.querySelectorAll(".tool-menu").forEach((menu) => {
  menu.addEventListener("toggle", () => {
    if (!menu.open) closeToolMenu(menu);
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      const submenu = menu.querySelector(".tool-submenu[open]");
      if (submenu) {
        submenu.open = false;
        submenu.querySelector("summary").focus();
      } else {
        closeToolMenu(menu);
        menu.querySelector("summary").focus();
      }
      event.preventDefault();
    }
  });
});

const workspace = document.querySelector(".workspace");
document.querySelectorAll("[data-layout-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.layoutMode;
    workspace.classList.remove("layout-both", "layout-editor", "layout-preview");
    workspace.classList.add(`layout-${mode}`);
    document.querySelectorAll("[data-layout-mode]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
    });
    closeToolMenu(button.closest(".tool-menu"));
    if (zoomFitMode) fitZoom(zoomFitMode);
  });
});

const zoomOut = document.querySelector("#zoom-out");
const zoomPercentage = document.querySelector("#zoom-percentage");
const zoomIn = document.querySelector("#zoom-in");
const zoomDefault = document.querySelector("#zoom-default");
const zoomFitWidth = document.querySelector("#zoom-fit-width");
const zoomFitHeight = document.querySelector("#zoom-fit-height");
const paperWrap = document.querySelector(".paper-wrap");
let zoomLevel = 75;
let zoomFitMode = null;
let jumpRequest = 0;

document.querySelector("#jump-to-pdf-button").addEventListener("click", () => {
  const request = ++jumpRequest;
  const line = (source.value.slice(0, source.selectionStart).match(/\n/g) || []).length + 1;
  const jump = () => {
    if (request !== jumpRequest) return;
    let target = null;
    let nearestLine = 0;
    preview.querySelectorAll("[data-source-line]").forEach((element) => {
      const sourceLine = Number(element.dataset.sourceLine);
      if (sourceLine <= line && sourceLine > nearestLine) {
        target = element;
        nearestLine = sourceLine;
      }
    });
    if (!target) return;
    if (target.hasAttribute("data-page-break-target")) {
      const page = target.closest(".paper-page");
      target = page.querySelector("[data-source-line]:not([data-page-break-target])") || page;
    }
    preview.querySelectorAll(".pdf-line-highlight").forEach((element) => {
      element.classList.remove("pdf-line-highlight");
    });
    const targetRect = target.getBoundingClientRect();
    const wrapRect = paperWrap.getBoundingClientRect();
    paperWrap.scrollTo({
      top: paperWrap.scrollTop + targetRect.top + targetRect.height / 2 - wrapRect.top - paperWrap.clientHeight / 2,
      behavior: "smooth"
    });
    // Restart the animation when the same line is selected again.
    void target.offsetWidth;
    target.classList.add("pdf-line-highlight");
    target.onanimationend = (event) => {
      if (event.animationName === "pdf-line-highlight") target.classList.remove("pdf-line-highlight");
    };
  };
  if (workspace.classList.contains("layout-editor")) {
    document.querySelector('[data-layout-mode="both"]').click();
    requestAnimationFrame(() => requestAnimationFrame(jump));
  } else {
    jump();
  }
});

function setZoom(level, fitMode = null) {
  zoomLevel = Math.round(Math.max(50, Math.min(200, level)));
  zoomFitMode = fitMode;
  paperWrap.classList.toggle("zoom-fit", fitMode !== null);
  paperWrap.classList.toggle("zoom-fit-height", fitMode === "height");
  preview.style.setProperty("--paper-zoom", String(zoomLevel / 100));
  zoomPercentage.value = `${zoomLevel}%`;
  zoomOut.disabled = zoomLevel === 50;
  zoomIn.disabled = zoomLevel === 200;
  updateSyllableDashes();
}

function fitZoom(mode) {
  const page = preview.querySelector(".paper-page");
  if (!page) return;
  paperWrap.classList.add("zoom-fit");
  paperWrap.classList.toggle("zoom-fit-height", mode === "height");
  const wrapStyle = window.getComputedStyle(paperWrap);
  const availableWidth = paperWrap.clientWidth -
    parseFloat(wrapStyle.paddingLeft) - parseFloat(wrapStyle.paddingRight);
  const availableHeight = paperWrap.clientHeight -
    parseFloat(wrapStyle.paddingTop) - parseFloat(wrapStyle.paddingBottom);
  const scale = mode === "width"
    ? availableWidth / preview.offsetWidth
    : Math.min(availableHeight / page.offsetHeight, 0.68);
  setZoom(mode === "width" ? Math.floor(scale * 100) : Math.round(scale * 100), mode);
  if (mode === "width" && paperWrap.scrollWidth > paperWrap.clientWidth) {
    const adjustedWidth = paperWrap.clientWidth -
      parseFloat(wrapStyle.paddingLeft) - parseFloat(wrapStyle.paddingRight);
    setZoom(Math.floor(adjustedWidth / preview.offsetWidth * 100), mode);
  }
  paperWrap.scrollLeft = 0;
  paperWrap.scrollTop = 0;
}

zoomOut.addEventListener("click", () => setZoom(zoomLevel - 10));
zoomIn.addEventListener("click", () => setZoom(zoomLevel + 10));
zoomPercentage.addEventListener("change", () => {
  const entered = zoomPercentage.value.trim().replace(/\s*%$/, "");
  const value = Number(entered);
  if (!entered || !Number.isFinite(value)) {
    zoomPercentage.value = `${zoomLevel}%`;
    return;
  }
  setZoom(value);
});
zoomPercentage.addEventListener("focus", () => zoomPercentage.select());
zoomPercentage.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    zoomPercentage.blur();
  }
});
zoomDefault.addEventListener("click", () => setZoom(75));
zoomFitWidth.addEventListener("click", () => fitZoom("width"));
zoomFitHeight.addEventListener("click", () => fitZoom("height"));
window.addEventListener("resize", () => {
  if (zoomFitMode) fitZoom(zoomFitMode);
});

function textNode(text) {
  return document.createTextNode(text);
}

const rhythmNames = {
  whole: "semibreve", half: "mínima", quarter: "semínima", eighth: "colcheia",
  sixteenth: "semicolcheia", thirtysecond: "fusa", sixtyfourth: "semifusa",
  restwhole: "pausa de semibreve", resthalf: "pausa de mínima",
  restquarter: "pausa de semínima", resteighth: "pausa de colcheia",
  restsixteenth: "pausa de semicolcheia", restthirtysecond: "pausa de fusa",
  dot: "ponto de aumento", fermata: "fermata"
};
const svgNamespace = "http://www.w3.org/2000/svg";

function svgElement(name, attributes) {
  const element = document.createElementNS(svgNamespace, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  return element;
}

function createRhythmElement(name, dotted = false, stemUp = false) {
  const symbol = document.createElement("span");
  symbol.className = `rhythm-symbol rhythm-${name === "fermata" ? "fermata-isolated" : name}${dotted ? " rhythm-dotted" : ""}`;
  if (stemUp && ["whole", "half", "quarter", "eighth", "sixteenth", "thirtysecond", "sixtyfourth"].includes(name)) {
    symbol.classList.add("rhythm-note-up");
  }
  if (!stemUp && ["half", "quarter", "eighth", "sixteenth", "thirtysecond", "sixtyfourth"].includes(name)) {
    symbol.classList.add("rhythm-note-down");
  }
  symbol.setAttribute("role", "img");
  symbol.setAttribute("aria-label", `${rhythmNames[name]}${dotted ? " pontuada" : ""}`);
  const svg = svgElement("svg", {
    viewBox: name === "dot" ? "0 0 8 32" : name === "fermata" ? "0 0 20 12" : "0 0 20 32",
    "aria-hidden": "true"
  });
  const add = (tag, attributes) => svg.append(svgElement(tag, attributes));
  if (name === "dot") {
    add("circle", { cx: "4", cy: "25", r: "2", fill: "currentColor" });
  } else if (name === "fermata") {
    add("path", { d: "M2 10a8 8 0 0 1 16 0", fill: "none", stroke: "currentColor", "stroke-width": "1.5" });
    add("circle", { cx: "10", cy: "9", r: "1.8", fill: "currentColor" });
  } else if (name.startsWith("rest")) {
    symbol.classList.add("rhythm-rest");
    if (name !== "restwhole" && name !== "resthalf") symbol.classList.add("rhythm-rest-extended");
    const centers = { restwhole: 16.5, resthalf: 20.5, restquarter: 16, resteighth: 17, restsixteenth: 17, restthirtysecond: 15.75 };
    const rest = svgElement("g", { transform: `translate(0 35.832) scale(.75) translate(0 ${-centers[name]})` });
    const addRest = (tag, attributes) => rest.append(svgElement(tag, attributes));
    if (name === "restwhole" || name === "resthalf") {
      addRest("rect", { x: "3", y: name === "restwhole" ? "14" : "18", width: "13", height: "5", fill: "currentColor" });
    } else if (name === "restquarter") {
      addRest("path", { d: "M12 3 6 11l5 5-4 5 5 4c-3-1-5 1-4 4 1-2 3-2 5-1l2-4-4-4 4-5-5-5z", fill: "currentColor" });
    } else if (name === "restthirtysecond") {
      addRest("path", { d: "M15 3 6 29M7 6c4 2 6 0 8-3M5 13c4 2 6 0 8-3M3 20c4 2 6 0 8-3",
        fill: "none", stroke: "currentColor", "stroke-width": "2" });
      [[7, 5], [5, 12], [3, 19]].forEach(([cx, cy]) =>
        addRest("circle", { cx, cy, r: "2.5", fill: "currentColor" }));
    } else {
      addRest("path", { d: "M13 8 7 28M5 10c4 2 7 0 8-2", fill: "none", stroke: "currentColor", "stroke-width": "2" });
      addRest("circle", { cx: "5", cy: "9", r: "3", fill: "currentColor" });
      if (name === "restsixteenth") {
        addRest("path", { d: "M10 16c-2 2-4 3-7 2", fill: "none", stroke: "currentColor", "stroke-width": "2" });
        addRest("circle", { cx: "3", cy: "17", r: "2.5", fill: "currentColor" });
      }
    }
    svg.append(rest);
  } else {
    const tiltedHead = "M2.302 26.710 A5 3 -20 1 0 11.698 23.290 A5 3 -20 1 0 2.302 26.710 Z";
    const wholeHead = "M.5 25 A6.5 3.3 0 1 0 13.5 25 A6.5 3.3 0 1 0 .5 25 Z";
    const cavity = "M4.462 23.817 A2.8 1.5 25 1 0 9.538 26.183 A2.8 1.5 25 1 0 4.462 23.817 Z";
    add("path", { class: "rhythm-notehead",
      d: (name === "whole" ? wholeHead : tiltedHead) + (name === "whole" || name === "half" ? cavity : ""),
      fill: "currentColor", "fill-rule": "evenodd",
      ...(symbol.classList.contains("rhythm-note-down") ? { transform: "translate(2.2 -21)" } : {}) });
    if (name !== "whole") {
      add("path", { class: "rhythm-stem", d: stemUp ? "M12 25V-1" : "M4.2 4V29", fill: "none", stroke: "currentColor", "stroke-width": "1.5" });
      const flags = { eighth: 1, sixteenth: 2, thirtysecond: 3, sixtyfourth: 4 }[name] || 0;
      const spacing = flags === 3 ? 3.8 : flags === 2 ? 4.2 : 6;
      for (let index = 0; index < flags; index++) {
        const y = stemUp ? -1 + index * spacing : 29 - index * spacing;
        const d = flags === 4
          ? (stemUp ? `M12 ${y}c4 .4 6.2 1.2 6.5 4-.6-1.4-3.2-1.7-6.5-1.8z`
            : `M4.2 ${y}c4-.4 6.2-1.2 6.5-4-.6 1.4-3.2 1.7-6.5 1.8z`)
          : (stemUp ? `M12.8 ${y}c3 .6 7 5.3 9.5 11.5-2.2-4-6.2-8.4-9.5-8.3z`
            : `M5 ${y}c3-.6 7-5.3 9.5-11.5-2.2 4-6.2 8.4-9.5 8.3z`);
        add("path", { class: "rhythm-flag", d, fill: "currentColor" });
      }
    }
  }
  if (dotted) add("circle", { cx: "16", cy: "24", r: "1.8", fill: "currentColor",
    ...(symbol.classList.contains("rhythm-note-down") ? { transform: "translate(2.2 -21)" } : {}) });
  symbol.append(svg);
  return symbol;
}

function createFermata(target) {
  const wrapper = document.createElement("span");
  wrapper.className = "rhythm-fermata";
  if (target.classList.contains("rhythm-symbol")) {
    wrapper.classList.add("fermata-rhythm");
    if (target.querySelector(".rhythm-notehead")) wrapper.classList.add("fermata-note");
  } else if (target.classList.contains("rhythm-tie")) {
    wrapper.classList.add("fermata-tie");
  }
  const mark = createRhythmElement("fermata");
  mark.className = "fermata-mark";
  wrapper.append(target, mark);
  return wrapper;
}

function findClosingBrace(text, openingBrace) {
  let depth = 0;
  for (let index = openingBrace; index < text.length; index++) {
    if (text[index] === "{") depth++;
    else if (text[index] === "}" && --depth === 0) return index;
  }
  return -1;
}

function parseTuplet(text, openingBrace) {
  const numberEnd = findClosingBrace(text, openingBrace);
  if (numberEnd < 0 || text[numberEnd + 1] !== "{") return null;
  const notesEnd = findClosingBrace(text, numberEnd + 1);
  if (notesEnd < 0) return null;
  return {
    number: text.slice(openingBrace + 1, numberEnd).trim(),
    notes: text.slice(numberEnd + 2, notesEnd).trim(),
    end: notesEnd
  };
}

function createTieArc() {
  const arc = svgElement("svg", { viewBox: "0 0 100 7", preserveAspectRatio: "none", "aria-hidden": "true" });
  arc.append(svgElement("path", { d: "M0 7 Q50 -7 100 7", fill: "none", stroke: "currentColor", "stroke-width": ".08em", "vector-effect": "non-scaling-stroke" }));
  return arc;
}

function appendRhythmContent(container, text, stemUp = false) {
  const pattern = /\\(tie|dottedtie|fermata)\{|\\(restwhole|resthalf|restquarter|resteighth|restsixteenth|restthirtysecond|whole|half|quarter|eighth|sixteenth|thirtysecond|dot|fermata)(?![a-zA-Z])(\.)?|\\(songspace)(?![a-zA-Z])/g;
  const tupletPattern = /\\tuplet\{/g;
  let cursor = 0;
  while (cursor < text.length) {
    pattern.lastIndex = cursor;
    tupletPattern.lastIndex = cursor;
    const match = pattern.exec(text);
    if (match && match[1]) {
      const end = findClosingBrace(text, match.index + match[0].length - 1);
      if (end >= 0) {
        match[2] = text.slice(match.index + match[0].length, end);
        match[0] = text.slice(match.index, end + 1);
      }
    }
    let tupletMatch;
    let tupletArgs;
    while ((tupletMatch = tupletPattern.exec(text))) {
      tupletArgs = parseTuplet(text, tupletMatch.index + tupletMatch[0].length - 1);
      if (tupletArgs) break;
    }
    const isTuplet = tupletMatch && (!match || tupletMatch.index < match.index);
    if (!match && !isTuplet) break;
    const matchIndex = isTuplet ? tupletMatch.index : match.index;
    const matchEnd = isTuplet ? tupletArgs.end + 1 : match.index + match[0].length;
    const preceding = text.slice(cursor, matchIndex);
    const adjacentDot = !isTuplet && match[2] === "dot" && /^\s*$/.test(preceding) &&
      container.lastElementChild?.matches(".rhythm-symbol, .rhythm-fermata.fermata-rhythm") &&
      container.lastChild === container.lastElementChild;
    if (preceding && !adjacentDot) container.append(textNode(preceding));
    if (isTuplet) {
      const tuplet = document.createElement("span");
      tuplet.className = "rhythm-tuplet rhythm-tuplet-up";
      const contents = document.createElement("span");
      contents.className = "rhythm-tuplet-content";
      appendRhythmContent(contents, tupletArgs.notes, stemUp);
      for (const node of Array.from(contents.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) {
          const spacing = document.createElement("span");
          spacing.className = "rhythm-tuplet-text";
          node.replaceWith(spacing);
          spacing.append(node);
        }
      }
      const bracket = document.createElement("span");
      bracket.className = "rhythm-tuplet-bracket";
      bracket.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "rhythm-tuplet-label";
      label.textContent = tupletArgs.number;
      bracket.append(label);
      tuplet.append(contents, bracket);
      container.append(tuplet);
    } else if (match[4] !== undefined) {
      container.append(createSongSpace());
    } else if (match[1] && !match[0].endsWith("}")) {
      container.append(textNode(match[0]));
    } else if (match[1] === "fermata") {
      const content = document.createElement("span");
      content.className = "fermata-text";
      appendRhythmContent(content, match[2], stemUp);
      const singleTarget = content.childNodes.length === 1 && content.firstElementChild?.matches(".rhythm-symbol:not(.rhythm-dot):not(.rhythm-fermata-isolated), .rhythm-tie");
      container.append(createFermata(singleTarget ? content.firstElementChild : content));
    } else if (match[1] !== undefined && match[0].endsWith("}")) {
      const tie = document.createElement("span");
      tie.className = match[1] === "dottedtie" ? "rhythm-tie is-dotted" : "rhythm-tie";
      const contents = document.createElement("span");
      contents.className = "rhythm-tie-content";
      appendRhythmContent(contents, match[2].trim(), stemUp);
      // Flex layout discards whitespace-only text nodes unless they are wrapped.
      for (const node of Array.from(contents.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = document.createElement("span");
          text.className = "rhythm-tie-text";
          node.replaceWith(text);
          text.append(node);
        }
      }
      tie.append(contents, createTieArc());
      container.append(tie);
    } else if (match[2] === "fermata" && !preceding &&
        container.lastChild === container.lastElementChild &&
        container.lastElementChild?.matches(".rhythm-symbol:not(.rhythm-dot):not(.rhythm-fermata-isolated)")) {
      const target = container.lastElementChild;
      container.removeChild(target);
      container.append(createFermata(target));
      if (match[3]) container.append(textNode(match[3]));
    } else {
      const dotted = match[3] === "." && !match[2].startsWith("rest") && match[2] !== "dot" && match[2] !== "fermata";
      container.append(createRhythmElement(match[2], dotted, stemUp));
      if (match[3] && !dotted) container.append(textNode(match[3]));
    }
    cursor = matchEnd;
  }
  if (cursor < text.length) container.append(textNode(text.slice(cursor)));
}

function formatTempo(figure, bpm) {
  const figures = {
    "1": "whole", "2": "half", "4": "quarter", "8": "eighth",
    "16": "sixteenth", "32": "thirtysecond", "64": "sixtyfourth",
    "𝅝": "whole", "𝅗𝅥": "half", "♩": "quarter", "♪": "eighth",
    "𝅘𝅥𝅯": "sixteenth", "𝅘𝅥𝅰": "thirtysecond", "𝅘𝅥𝅱": "sixtyfourth"
  };
  const value = figure.trim();
  const numberMatch = value.match(/^(\d+)(p)?$/i);
  if (numberMatch) {
    const symbol = figures[numberMatch[1]];
    return symbol
      ? `\\${symbol}${numberMatch[2] ? "." : ""} = ${bpm.trim()}`
      : `[Figura inválida: ${value}]`;
  }
  const named = value.match(/^\\(whole|half|quarter|eighth|sixteenth|thirtysecond)(\.)?$/);
  const unicode = value.match(/^(𝅝|𝅗𝅥|♩|♪|𝅘𝅥𝅯|𝅘𝅥𝅰|𝅘𝅥𝅱)(\.)?$/u);
  if (named || unicode) {
    const match = named || unicode;
    return `\\${named ? match[1] : figures[match[1]]}${match[2] || ""} = ${bpm.trim()}`;
  }
  return `[Figura inválida: ${value}]`;
}

function createTempo(text) {
  const tempo = document.createElement("span");
  tempo.className = "observation-tempo";
  const match = text.match(/^\\(whole|half|quarter|eighth|sixteenth|thirtysecond|sixtyfourth)(\.)?(.*)$/);
  if (match) {
    const figure = createRhythmElement(match[1], !!match[2], true);
    figure.classList.add("tempo-figure");
    tempo.append(figure, textNode(match[3]));
  } else {
    tempo.textContent = text;
  }
  return tempo;
}

function createMeter(meter, hidden = false) {
  const element = document.createElement("span");
  element.className = "measure-meter";
  if (hidden) {
    element.classList.add("measure-meter-hidden");
    element.setAttribute("aria-hidden", "true");
  } else {
    element.setAttribute("aria-label", `compasso ${meter.top} por ${meter.bottom}`);
  }
  [meter.top, meter.bottom].forEach((value, index) => {
    if (index === 1) {
      const separator = document.createElement("span");
      separator.className = "measure-meter-separator";
      separator.setAttribute("aria-hidden", "true");
      separator.textContent = "\u2014";
      element.append(separator);
    }
    const number = document.createElement("span");
    number.textContent = value;
    element.append(number);
  });
  return element;
}

function createBar(type) {
  const bar = document.createElement("span");
  bar.className = `measure-bar measure-bar-${type}`;
  const labels = {
    single: "barra simples de compasso",
    dashed: "barra tracejada de compasso",
    double: "barra dupla de compasso",
    final: "barra final de compasso"
  };
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", labels[type]);
  return bar;
}

function createMeterBar(meter, hidden = false) {
  const element = document.createElement("span");
  element.className = hidden ? "measure-signature measure-signature-special" : "measure-signature";
  const bar = createBar("single");
  bar.classList.add("measure-signature-bar");
  element.append(createMeter(meter, hidden), bar);
  return element;
}

function splitChords(value) {
  const chords = [];
  let depth = 0;
  let braceDepth = 0;
  let start = 0;
  let index = 0;
  for (const character of value) {
    if (character === "{") {
      braceDepth++;
    } else if (character === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (character === "(" && braceDepth === 0) {
      depth++;
    } else if (character === ")" && braceDepth === 0) {
      depth = Math.max(0, depth - 1);
    } else if ((character === "," || /\s/.test(character)) && depth === 0 && braceDepth === 0) {
      const commandSpace = character === " " && /[a-zH-Z]/.test(value[index + 1] || "") &&
        /\\(?:dim|maj|dss|dfs|sh|fl|na)$/.test(value.slice(start, index));
      if (!commandSpace) {
        const chord = value.slice(start, index).trim();
        if (chord) chords.push(chord);
        start = index + character.length;
      }
    }
    index += character.length;
  }
  const lastChord = value.slice(start).trim();
  if (lastChord) chords.push(lastChord);
  return chords.length ? chords : [value];
}

function maskComments(text) {
  return text.split("\n").map((line) => {
    const comment = analyzeComment(line);
    return comment.index < 0 ? line :
      line.slice(0, comment.index) + " ".repeat(line.length - comment.index);
  }).join("\n");
}

function unescapePercents(line) {
  const { escapes } = analyzeComment(line);
  for (let index = escapes.length - 1; index >= 0; index--) {
    const offset = escapes[index];
    line = line.slice(0, offset) + line.slice(offset + 1);
  }
  return line;
}

function getChordsInOrder(text) {
  const chords = new Map();
  const chordPattern = /\\chord\{((?:[^{}]|\\ext\{[^{}]*\}\{[^{}]*\})*)\}/g;
  for (const match of maskComments(text).matchAll(chordPattern)) {
    splitChords(match[1]).forEach((chord) => {
      const name = chord.trim();
      if (!name) return;
      if (!chords.has(name)) chords.set(name, { name });
    });
  }
  return Array.from(chords.values());
}

function updateDocumentStatus() {
  const isSaved = savedSource !== null && getDocumentText() === savedSource;
  const fileName = documentStatus.querySelector(".document-file-name");
  const draftPrefix = "Rascunho: ";
  const displayFileName = documentFileName.startsWith(draftPrefix)
    ? `${documentFileName.slice(draftPrefix.length)} (rascunho)`
    : documentFileName;
  fileName.hidden = documentFileName === "Sem arquivo";
  fileName.textContent = displayFileName;
  fileName.title = displayFileName;
  documentStatus.dataset.saved = String(isSaved);
  documentStatus.querySelector(".document-status-label").textContent = isSaved ? "Salvo" : "Não salvo";
}

source.addEventListener("document-saved", (event) => {
  savedSource = event.detail.text;
  if (typeof event.detail.name === "string") documentFileName = event.detail.name;
  updateDocumentStatus();
});

const notePitches = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const accidentalOffsets = {
  "": 0, "#": 1, "♯": 1, "\\sh": 1,
  b: -1, "♭": -1, "\\fl": -1,
  x: 2, "𝄪": 2, "♯♯": 2, "\\dss": 2,
  bb: -2, "𝄫": -2, "♭♭": -2, "\\dfs": -2
};
const sharpNotes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNotes = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const notePattern = "([A-G])(bb|♭♭|♯♯|\\\\(?:dss|dfs|sh|fl)(?![a-zA-Z])|#|b|x|♯|♭|𝄪|𝄫)?";
const rootPattern = new RegExp(`^${notePattern}`, "u");

function noteMatchLength(text, match) {
  const length = match[0].length;
  return match[2]?.startsWith("\\") && /^ [a-zA-Z]/.test(text.slice(length)) ? length + 1 : length;
}

function transposeChord(value, state) {
  if (state.semitones === 0) return value;
  const leading = value.match(/^\s*/)[0];
  const chord = value.slice(leading.length);
  const root = chord.match(rootPattern);
  if (!root) return value;
  const rootLength = noteMatchLength(chord, root);
  const pitchOf = (note, accidental) =>
    ((notePitches[note] + accidentalOffsets[accidental || ""] + state.semitones) % 12 + 12) % 12;
  const rootPitch = pitchOf(root[1], root[2]);
  if (state.preferSharps === null) {
    const minor = chord.slice(rootLength).startsWith("m");
    state.preferSharps = ![3, 5, 8, 10].includes(rootPitch) &&
      !(minor && [0, 2, 7].includes(rootPitch));
  }
  const names = state.preferSharps ? sharpNotes : flatNotes;
  const suffix = chord.slice(rootLength);
  let result = leading + names[rootPitch];
  let depth = 0;
  for (let index = 0; index < suffix.length; index++) {
    const character = suffix[index];
    if (character === "{") depth++;
    if (character === "}") depth--;
    const bass = character === "/" && depth === 0 ? suffix.slice(index + 1).match(rootPattern) : null;
    if (bass) {
      result += `/${names[pitchOf(bass[1], bass[2])]}`;
      index += noteMatchLength(suffix.slice(index + 1), bass);
    } else {
      result += character;
    }
  }
  return result;
}

function applyTranspose(state, semitones) {
  state.semitones = (state.semitones + semitones % 12 + 12) % 12;
  state.preferSharps = null;
}

const accidentalSymbols = { b: "b", "#": "#", x: "×", bb: "bb" };
const svgAccidentalSymbols = { b: "♭", "#": "♯", x: "𝄪", bb: "𝄫" };
const svgAccidentalInputSymbols = {
  "♯♯": "x", "♭♭": "bb", "𝄪": "x", "𝄫": "bb", "♯": "#", "♭": "b"
};
const chordCommandSymbols = {
  "\\dim": "°", "\\maj": "Δ",
  "\\sh": "#", "\\fl": "b",
  "\\dss": "×", "\\dfs": "bb", "\\na": "♮"
};
const nativeAccidentals = { "♯": "#", "♭": "b", "𝄪": "×", "𝄫": "bb", "♯♯": "×", "♭♭": "bb" };
const notationGlyphs = {
  "♯": {
    className: "sharp",
    viewBox: "0 0 16 32",
    path: "M4 1h1.4v30H4z M10 0h1.4v30H10z M1 10l14-4v4L1 14z M1 21l14-4v4L1 25z"
  },
  "𝄪": {
    className: "double-sharp",
    viewBox: "0 0 100 100",
    path: "M0 0 C12 9 23 10 34 3 C29 18 35 26 50 42 C65 26 71 18 66 3 C77 10 88 9 100 0 C91 12 90 23 97 34 C82 29 74 35 58 50 C74 65 82 71 97 66 C90 77 91 88 100 100 C88 91 77 90 66 97 C71 82 65 74 50 58 C35 74 29 82 34 97 C23 90 12 91 0 100 C9 88 10 77 3 66 C18 71 26 65 42 50 C26 35 18 29 3 34 C10 23 9 12 0 0 Z"
  },
  "°": {
    className: "diminished",
    viewBox: "0 0 24 24",
    path: "M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22zm0 5a6 6 0 1 1 0 12a6 6 0 1 1 0-12z",
    fillRule: "evenodd"
  }
};

function formatNativeAccidentals(value) {
  return value.replace(/♯♯|♭♭|♯|♭|𝄪|𝄫/gu, (symbol) => nativeAccidentals[symbol]);
}

function formatChordText(value, useAccidentalSvgs = false) {
  const normalized = useAccidentalSvgs
    ? value.replace(/♯♯|♭♭|♯|♭|𝄪|𝄫/gu, (symbol) => svgAccidentalInputSymbols[symbol])
    : value;
  const commands = useAccidentalSvgs
    ? { ...chordCommandSymbols, "\\sh": "#", "\\fl": "b", "\\dss": "x", "\\dfs": "bb" }
    : chordCommandSymbols;
  const symbols = useAccidentalSvgs ? svgAccidentalSymbols : accidentalSymbols;
  const formatted = normalized.replace(/\\(?:dim|maj|dss|dfs|sh|fl|na)(?![a-zA-Z])(?: (?=[a-zA-Z]))?/g,
    (token) => commands[token.trimEnd()])
    .replace(/(^|\/)([A-G])(bb|b|#|x)|(bb|b|#|x)(?=\d)/g,
    (_, prefix, note, noteAccidental, degreeAccidental) => noteAccidental
      ? `${prefix}${note}${symbols[noteAccidental]}`
      : symbols[degreeAccidental]);
  return useAccidentalSvgs ? formatted : formatNativeAccidentals(formatted);
}

function formatAlteration(value, useAccidentalSvgs = false) {
  if (useAccidentalSvgs) {
    const normalized = value.replace(/♯♯|♭♭|♯|♭|𝄪|𝄫/gu,
      (symbol) => svgAccidentalInputSymbols[symbol]);
    const commands = { ...chordCommandSymbols, "\\sh": "#", "\\fl": "b", "\\dss": "𝄪", "\\dfs": "𝄫" };
    return normalized.replace(/\\[a-zA-Z]+|bb|b|#|x/g,
      (token) => commands[token] || svgAccidentalSymbols[token] || token);
  }
  return formatNativeAccidentals(value.replace(/\\[a-zA-Z]+|bb|b|#|x/g,
    (token) => chordCommandSymbols[token] || accidentalSymbols[token] || token));
}

function createChordText(value, useAccidentalSvgs = false) {
  const element = document.createElement("span");
  if (!useAccidentalSvgs) {
    element.textContent = value;
    return element;
  }
  value.split(/([♯𝄪°])/u).forEach((part) => {
    const definition = notationGlyphs[part];
    if (!definition) {
      element.append(textNode(part));
      return;
    }
    const symbol = document.createElement("span");
    symbol.className = `chord-symbol ${definition.className}`;
    const accessibleText = document.createElement("span");
    accessibleText.className = "chord-symbol-text";
    accessibleText.textContent = part;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", definition.viewBox);
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", definition.path);
    if (definition.fillRule) path.setAttribute("fill-rule", definition.fillRule);
    svg.append(path);
    symbol.append(accessibleText, svg);
    element.append(symbol);
  });
  return element;
}

function createChordAlteration(upper, lower, useAccidentalSvgs = false) {
  const alteration = document.createElement("span");
  alteration.className = "chord-alteration";
  [upper, lower].forEach((figure) => {
    const row = document.createElement("span");
    row.append(createChordText(formatAlteration(figure, useAccidentalSvgs), useAccidentalSvgs));
    alteration.append(row);
  });
  return alteration;
}

function createChordName(value, useAccidentalSvgs = false) {
  const name = document.createElement("span");
  name.className = "chord-name";
  const pattern = /\\ext\{([^{}]*)\}\{([^{}]*)\}/g;
  let cursor = 0;
  for (const match of value.matchAll(pattern)) {
    name.append(createChordText(formatChordText(value.slice(cursor, match.index), useAccidentalSvgs), useAccidentalSvgs));
    name.append(createChordAlteration(match[1], match[2], useAccidentalSvgs));
    cursor = match.index + match[0].length;
  }
  name.append(createChordText(formatChordText(value.slice(cursor), useAccidentalSvgs), useAccidentalSvgs));
  return name;
}

function createDynamics(value) {
  const dynamics = document.createElement("span");
  dynamics.className = "dynamics";
  const marking = document.createElement("strong");
  marking.textContent = value;
  dynamics.append(marking);
  return dynamics;
}

function createSongSpace() {
  const space = document.createElement("span");
  space.className = "song-space";
  space.setAttribute("aria-hidden", "true");
  return space;
}

function createTextBox(text) {
  const box = document.createElement("span");
  box.className = "observation-box";
  box.textContent = text;
  return box;
}

function createObservation(text) {
  const observation = document.createElement("span");
  observation.className = "section-observation observation";
  const inlinePattern = /\\textbox\{([^{}]*)\}|\\bpm\{([^{}]*)\}\{([^{}]*)\}|\\dynamics\{([^{}]*)\}|\\(songspace)(?![a-zA-Z])|(\\(?:whole|half|quarter|eighth|sixteenth|thirtysecond)\.?|♩)\s*=\s*(\d+(?:[.,]\d+)?)/g;
  let cursor = 0;
  for (const match of text.matchAll(inlinePattern)) {
    appendRhythmContent(observation, text.slice(cursor, match.index), true);
    let inline;
    if (match[5] !== undefined) {
      inline = createSongSpace();
    } else if (match[4] !== undefined) {
      inline = createDynamics(match[4]);
    } else if (match[1] !== undefined) {
      inline = createTextBox(match[1]);
    } else {
      inline = createTempo(match[2] !== undefined ? formatTempo(match[2], match[3]) : formatTempo(match[6], match[7]));
    }
    observation.append(inline);
    cursor = match.index + match[0].length;
  }
  appendRhythmContent(observation, text.slice(cursor), true);
  return observation;
}

function renderLine(line, meter, transpose, useAccidentalSvgs = false, noChords = false) {
  const paragraph = document.createElement("p");
  paragraph.className = "song-line";
  if (!line) {
    paragraph.classList.add("blank-line");
    paragraph.setAttribute("aria-hidden", "true");
    return paragraph;
  }
  const tokenPattern = /\\chord\{((?:[^{}]|\\ext\{[^{}]*\}\{[^{}]*\})*)\}|\\meter\{([^{}]*)\}\{([^{}]*)\}|\\(singlebar|dashedbar|doublebar|finalbar|specialbar)(?![a-zA-Z])|\\observation\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}|\\dynamics\{([^{}]*)\}|\\(songspace)(?![a-zA-Z])|\\endingmark\{([^{}]*)\}|\\(tie|dottedtie|fermata|tuplet)\{|\\(textbox|inlinechord)\{([^{}]*)\}/g;
  const matches = [];
  let token;
  while ((token = tokenPattern.exec(line))) {
    if (token[9]) {
      const openingBrace = token.index + token[0].length - 1;
      const tuplet = token[9] === "tuplet" ? parseTuplet(line, openingBrace) : null;
      const end = tuplet ? tuplet.end : findClosingBrace(line, openingBrace);
      if (end < 0) continue;
      const content = line.slice(token.index + token[0].length, end);
      if ((token[9] === "tie" || token[9] === "dottedtie") &&
          /\\chord\{|\\(?:singlebar|dashedbar|doublebar|finalbar|specialbar|meter)(?![a-zA-Z])/.test(content)) {
        token[12] = content;
        token[0] = line.slice(token.index, end + 1);
        matches.push(token);
      }
      tokenPattern.lastIndex = end + 1;
    } else if (token[10] === undefined || noChords) {
      matches.push(token);
    }
  }
  const isChordOrBarMatch = (candidate) =>
    candidate && (candidate[1] !== undefined ||
      /^(singlebar|dashedbar|doublebar|finalbar)$/.test(candidate[4] || ""));
  let cursor = 0;
  matches.forEach((match, index) => {
    if (match.index > cursor) {
      const lyric = document.createElement("span");
      lyric.className = "lyric";
      appendRhythmContent(lyric, line.slice(cursor, match.index));
      paragraph.append(lyric);
    }

    if (match[12] !== undefined) {
      const tie = document.createElement("span");
      tie.className = `rhythm-tie rhythm-tie-line${match[9] === "dottedtie" ? " is-dotted" : ""}`;
      const contents = document.createElement("span");
      contents.className = "rhythm-tie-content";
      const inner = renderLine(match[12].trim(), meter, transpose, useAccidentalSvgs, noChords);
      const previous = paragraph.lastElementChild;
      if (previous?.matches(".chord-lyric-group") && !previous.querySelector(".lyric").hasChildNodes() &&
          inner.firstElementChild?.matches(".lyric")) {
        previous.querySelector(".lyric").replaceWith(inner.firstElementChild);
        contents.append(previous);
      }
      contents.append(...inner.childNodes);
      tie.append(contents, createTieArc());
      paragraph.append(tie);
      cursor = match.index + match[0].length;
    } else if (match[2] !== undefined) {
      meter.top = match[2];
      meter.bottom = match[3];
      paragraph.append(createMeterBar(meter));
      cursor = match.index + match[0].length;
    } else if (match[4]) {
      if (match[4] === "specialbar") {
        paragraph.append(createMeterBar(meter, true));
      } else {
        const types = { singlebar: "single", dashedbar: "dashed", doublebar: "double", finalbar: "final" };
        paragraph.append(createBar(types[match[4]]));
      }
      const nextMatch = matches[index + 1];
      const separator = nextMatch ? line.slice(match.index + match[0].length, nextMatch.index) : "";
      cursor = match[4] !== "specialbar" && isChordOrBarMatch(nextMatch) && /^\s*$/.test(separator)
        ? nextMatch.index
        : match.index + match[0].length;
    } else if (match[5] !== undefined) {
      const group = document.createElement("span");
      group.className = "chord-group";
      if (!line.slice(match.index + match[0].length).trim()) {
        group.classList.add("line-end-observation");
      }
      const observation = createObservation(match[5]);
      observation.classList.add("line-observation");
      const spacer = document.createElement("span");
      spacer.className = "lyric";
      spacer.setAttribute("aria-hidden", "true");
      group.append(observation, spacer);
      paragraph.append(group);
      cursor = match.index + match[0].length;
    } else if (match[6] !== undefined) {
      paragraph.append(createDynamics(match[6]));
      cursor = match.index + match[0].length;
    } else if (match[7] !== undefined) {
      paragraph.append(createSongSpace());
      cursor = match.index + match[0].length;
    } else if (match[8] !== undefined) {
      const group = document.createElement("span");
      group.className = "chord-group ending-mark-group";
      const row = document.createElement("span");
      row.className = "ending-mark-row";
      const endingMark = document.createElement("span");
      endingMark.className = "ending-mark";
      endingMark.textContent = match[8];
      const spacer = document.createElement("span");
      spacer.className = "lyric";
      spacer.setAttribute("aria-hidden", "true");
      row.append(endingMark);
      group.append(row, spacer);
      paragraph.append(group);
      cursor = match.index + match[0].length;
    } else if (match[10] !== undefined) {
      const lyric = document.createElement("span");
      lyric.className = "lyric";
      if (match[10] === "textbox") {
        lyric.append(createTextBox(match[11]));
      } else {
        const chord = document.createElement("span");
        chord.className = "inline-chord";
        chord.textContent = match[11];
        lyric.append(chord);
      }
      paragraph.append(lyric);
      cursor = match.index + match[0].length;
    } else {
      const group = document.createElement("span");
      group.className = "chord-group chord-lyric-group";
      const chord = document.createElement("span");
      chord.className = "chord";
      const chords = splitChords(match[1]);
      chords.forEach((value, chordIndex) => {
        if (chordIndex > 0) {
          chord.append(textNode(" "));
        }
        chord.append(createChordName(transposeChord(value, transpose), useAccidentalSvgs));
      });
      const nextMatch = matches[index + 1];
      const lyricEnd = nextMatch ? nextMatch.index : line.length;
      const sourceLyricText = line.slice(match.index + match[0].length, lyricEnd);
      const lyricText = isChordOrBarMatch(nextMatch) && /^\s*$/.test(sourceLyricText)
        ? ""
        : sourceLyricText;
      const explicitSyllable = lyricText.match(/^\{([^{}]*)\}/);
      const continuation = explicitSyllable ? lyricText.slice(explicitSyllable[0].length) : "";
      const lyric = document.createElement("span");
      lyric.className = "lyric";
      appendRhythmContent(lyric, explicitSyllable ? explicitSyllable[1] : lyricText);
      const nextText = continuation || (nextMatch && nextMatch[1] !== undefined
        ? line.slice(nextMatch.index + nextMatch[0].length).replace(/^\{([^{}]*)\}/, "$1")
        : "");
      const lastNode = lyric.lastChild?.nodeType === Node.TEXT_NODE ? lyric.lastChild
        : lyric.lastElementChild === lyric.lastChild
          ? lyric.lastElementChild?.querySelector(":scope > .fermata-text")?.lastChild : null;
      const lastText = lastNode?.nodeType === Node.TEXT_NODE ? lastNode : null;
      const nextSyllable = nextText.replace(/^\\fermata\{([^{}]*)\}/, "$1");
      const explicitHyphen = lastText && /[\p{L}\p{M}]-$/u.test(lastText.data) &&
        /^[\p{L}\p{M}]/u.test(nextSyllable);
      if (explicitHyphen) lastText.data = lastText.data.slice(0, -1);
      if (lastText && /[\p{L}\p{M}]$/u.test(lastText.data) &&
          /^[\p{L}\p{M}]/u.test(nextSyllable)) {
        lyric.classList.add("syllable-connector");
        if (explicitHyphen) {
          const hyphen = document.createElement("span");
          hyphen.className = "syllable-hyphen";
          hyphen.textContent = "-";
          lyric.append(hyphen);
        }
        const dashes = document.createElement("span");
        dashes.className = "syllable-dashes";
        if (chords.length === 1 || explicitHyphen) dashes.classList.add("syllable-dashes-auto");
        dashes.setAttribute("aria-hidden", "true");
        const row = document.createElement("span");
        row.className = "syllable-dashes-row";
        const dash = document.createElement("span");
        dash.textContent = "-";
        row.append(dash);
        dashes.append(row);
        lyric.append(dashes);
      }
      group.append(chord, lyric);
      paragraph.append(group);
      if (continuation) {
        const remainingLyric = document.createElement("span");
        remainingLyric.className = "lyric";
        appendRhythmContent(remainingLyric, continuation);
        paragraph.append(remainingLyric);
      }
      cursor = lyricEnd;
    }
  });

  if (cursor < line.length) {
    const lyric = document.createElement("span");
    lyric.className = "lyric";
    appendRhythmContent(lyric, line.slice(cursor));
    paragraph.append(lyric);
  }

  if (!paragraph.childNodes.length) {
    paragraph.append(textNode("\u00a0"));
  }
  if (paragraph.querySelector(".lyric .rhythm-symbol:not(.rhythm-dot):not(.rhythm-fermata-isolated)")) {
    const hasLyrics = Array.from(paragraph.querySelectorAll(".lyric")).some((lyric) => {
      const textNodes = document.createTreeWalker(lyric, NodeFilter.SHOW_TEXT);
      while (textNodes.nextNode()) {
        const node = textNodes.currentNode;
        if (node.data.trim() && !node.parentElement.closest(".rhythm-tuplet-bracket")) return true;
      }
      return false;
    });
    paragraph.classList.toggle("rhythm-only", !hasLyrics);
  }
  return paragraph;
}

function appendSection(container, section, meter, transpose, useAccidentalSvgs) {
  const sectionElement = document.createElement("section");
  sectionElement.className = "song-section";
  if (section.type === "chorus") {
    sectionElement.classList.add("song-section-chorus");
  }
  if (section.noChords) {
    sectionElement.classList.add("song-section-no-chords");
  }
  const header = document.createElement("div");
  header.className = "section-header";
  if (section.mark) {
    const mark = document.createElement("div");
    mark.className = "section-mark";
    mark.textContent = section.mark;
    mark.dataset.sourceLine = section.sourceLine;
    header.append(mark);
  }
  if (section.tempo !== null) {
    const tempo = createTempo(formatTempo(section.tempo.figure, section.tempo.bpm));
    tempo.dataset.sourceLine = section.tempo.sourceLine;
    header.append(tempo);
  }
  section.observations.forEach((observation) => {
    const element = createObservation(observation.text);
    element.dataset.sourceLine = observation.sourceLine;
    header.append(element);
  });
  if (header.childNodes.length) {
    sectionElement.append(header);
  }
  section.lines.forEach((line) => {
    if (typeof line === "string") {
      sectionElement.append(renderLine(line, meter, transpose, useAccidentalSvgs, section.noChords));
    } else if (line.text !== undefined) {
      const element = renderLine(line.text, meter, transpose, useAccidentalSvgs, section.noChords);
      if (line.text) element.dataset.sourceLine = line.sourceLine;
      sectionElement.append(element);
    } else if (line.transpose !== undefined) {
      applyTranspose(transpose, line.transpose);
    } else {
      transpose.preferSharps = line.preferSharps;
    }
  });
  container.append(sectionElement);
}

function parseDiagramOptions(options) {
  const values = {};
  const pattern = /\s*([a-z]+)\s*=\s*(?:\{([^{}]*)\}|([^,\s]+))\s*(?:,|$)/gy;
  let cursor = 0;
  while (cursor < options.length) {
    if (!options.slice(cursor).trim()) break;
    pattern.lastIndex = cursor;
    const match = pattern.exec(options);
    if (!match) {
      return { error: "Opções de diagrama inválidas." };
    }
    values[match[1]] = (match[2] ?? match[3]).trim();
    cursor = pattern.lastIndex;
  }
  const unknown = Object.keys(values).find((key) =>
    !["instrument", "frets", "notes", "barrefret", "barrestartstring", "barreendstring", "capo"].includes(key));
  if (unknown) return { error: `Opção de diagrama desconhecida: ${unknown}.` };
  if (values.instrument !== undefined &&
      !Object.prototype.hasOwnProperty.call(diagramInstrumentTypes, values.instrument)) {
    return { error: "Instrumento inválido: use guitar, cavaco ou ukulele." };
  }
  const frets = (values.frets ?? "").split(",").map((value) => value.trim());
  const notes = (values.notes ?? "").split(",").map((value) => value.trim());
  if (![4, 6].includes(frets.length) || frets.some((value) => !/^-?\d+$/.test(value))) {
    return { error: "Informe quatro ou seis posições inteiras em frets." };
  }
  const instrumentType = values.instrument === undefined
    ? (frets.length === 6 ? "violao" : "")
    : diagramInstrumentTypes[values.instrument];
  const instrument = instrumentType ? diagramInstrumentNames[instrumentType] : "";
  if (instrumentType && diagramTunings[instrumentType].length !== frets.length) {
    return { error: `O instrumento ${values.instrument} exige ${diagramTunings[instrumentType].length} posições em frets.` };
  }
  if (frets.some((value) => Number(value) > 24)) {
    return { error: "O diagrama aceita até 24 casas." };
  }
  if (notes.length !== frets.length || notes.some((value) => !value)) {
    return { error: `Informe ${frets.length} notas em notes.` };
  }
  const barreFret = values.barrefret ?? "0";
  const barreStart = values.barrestartstring ?? String(frets.length);
  const barreEnd = values.barreendstring ?? "1";
  if (values.capo !== undefined && !/^(?:[1-9]|1[0-2])$/.test(values.capo)) {
    return { error: "Capo inválido: use uma casa de 1 a 12." };
  }
  if (!/^\d+$/.test(barreFret) || Number(barreFret) > 24 ||
      !/^\d+$/.test(barreStart) || Number(barreStart) < 1 || Number(barreStart) > frets.length ||
      !/^\d+$/.test(barreEnd) || Number(barreEnd) < 1 || Number(barreEnd) > Number(barreStart)) {
    return { error: `Pestana inválida: use casa de 0 a 24 e cordas de 1 a ${frets.length}, da mais grave à mais aguda.` };
  }
  return {
    frets: frets.map(Number), notes,
    barreFret: Number(barreFret), barreStart: Number(barreStart), barreEnd: Number(barreEnd),
    capo: Number(values.capo ?? 0),
    instrument,
    instrumentType
  };
}

function diagramText(value) {
  return formatChordText(value);
}

function createDiagram(entry, fretCount) {
  const { frets, notes, barreFret, barreStart, barreEnd, capo } = entry;
  const stringCount = frets.length;
  const stringSpacing = 80 / (stringCount - 1);
  const rows = Math.max(fretCount, ...frets, barreFret);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("diagram");
  if (entry.instrument) svg.dataset.instrument = entry.instrument;
  svg.setAttribute("viewBox", `-21 -18.3 122 ${rows * 20 + 35.3}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Diagrama de ${entry.name}`);
  const add = (tag, attributes) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    svg.append(element);
    return element;
  };
  for (let string = 0; string < stringCount; string++) {
    const x = string * stringSpacing;
    add("line", { x1: x, x2: x, y1: 0, y2: rows * 20, class: "diagram-line" });
  }
  add("polygon", { points: "-5,-5.5 85,-5.5 80,0 0,0", fill: "currentColor", class: "diagram-nut" });
  for (let fret = 1; fret <= rows; fret++) {
    add("line", { x1: 0, x2: 80, y1: fret * 20, y2: fret * 20, class: "diagram-line" });
  }
  if (barreFret > 0) {
    const y = barreFret * 20 - 10;
    add("line", {
      x1: (stringCount - barreStart) * stringSpacing,
      x2: (stringCount - barreEnd) * stringSpacing,
      y1: y,
      y2: y,
      class: "diagram-barre"
    });
  }
  const capoLabel = capo ? formatCapoNumber(capo, "roman") : "";
  if (capoLabel) {
    const label = add("text", { x: 87, y: 13, class: "diagram-note diagram-fret-label" });
    label.textContent = capoLabel;
  }
  frets.forEach((fret, index) => {
    const x = index * stringSpacing;
    if (fret < 0) {
      add("path", { d: `M${x - 3} -15.05 L${x + 3} -9.05 M${x - 3} -9.05 L${x + 3} -15.05`, class: "diagram-line" });
    } else if (fret === 0) {
      add("circle", { cx: x, cy: -12.75, r: 3.6, class: "diagram-open" });
    } else {
      add("circle", { cx: x, cy: fret * 20 - 10, r: 4, class: "diagram-finger" });
    }
    const label = add("text", { x, y: rows * 20 + 12, class: "diagram-note diagram-string-note" });
    label.textContent = diagramText(notes[index]);
  });
  return svg;
}

function appendDictionary(container, diagrams, title, fretCount, sourceLine, useAccidentalSvgs) {
  if (!title && !diagrams.some(Boolean)) {
    diagrams.forEach(() => container.append(renderLine("")));
    return;
  }
  const section = document.createElement("section");
  section.className = "dictionary-section";
  if (title) {
    const heading = document.createElement("h2");
    heading.textContent = title;
    heading.dataset.sourceLine = sourceLine;
    section.append(heading);
  }

  const grid = document.createElement("div");
  grid.className = "dictionary-grid";
  if (!title) grid.dataset.sourceLine = sourceLine;
  diagrams.forEach((entry) => {
    if (!entry) {
      const blank = document.createElement("div");
      blank.className = "dictionary-blank";
      blank.setAttribute("aria-hidden", "true");
      grid.append(blank);
      return;
    }
    const card = document.createElement("div");
    card.className = "diagram-card";
    card.dataset.sourceLine = entry.sourceLine;
    const label = document.createElement("strong");
    label.append(createChordName(entry.name, useAccidentalSvgs));
    card.append(label);
    if (entry.error) {
      const error = document.createElement("span");
      error.className = "diagram-error";
      error.textContent = entry.error;
      card.append(error);
    } else {
      card.append(createDiagram(entry, fretCount));
    }
    grid.append(card);
  });
  section.append(grid);
  container.append(section);
}

function metadataError(message) {
  const error = document.createElement("p");
  error.className = "metadata-error";
  error.setAttribute("role", "alert");
  error.textContent = message;
  return error;
}

function createMusicLink(value) {
  let url;
  try {
    const markdownLink = value.match(/^\[[^\]\r\n]*\]\(([^\r\n]+)\)$/);
    url = new URL(markdownLink ? markdownLink[1] : value);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return metadataError("Link inválido: informe uma URL HTTP ou HTTPS.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return metadataError("Link inválido: informe uma URL HTTP ou HTTPS.");
  }
  if (typeof qrcode !== "function") {
    return metadataError("Não foi possível carregar o gerador de QR code.");
  }

  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  const qr = qrcode(0, "M");
  qr.addData(url.href);
  try {
    qr.make();
  } catch (error) {
    if (typeof error !== "string" || !error.startsWith("code length overflow.")) throw error;
    return metadataError("O link é longo demais para gerar um QR code.");
  }

  const count = qr.getModuleCount();
  const quietZone = 4;
  const size = count + quietZone * 2;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("metadata-qr");
  svg.style.setProperty("--qr-quiet-zone", `${quietZone / size * 100}%`);
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "QR code do link da música");
  const background = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  background.setAttribute("width", size);
  background.setAttribute("height", size);
  background.setAttribute("fill", "white");
  const modules = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const squares = [];
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (qr.isDark(row, column)) squares.push(`M${column + quietZone} ${row + quietZone}h1v1h-1z`);
    }
  }
  modules.setAttribute("d", squares.join(""));
  svg.append(background, modules);
  const link = document.createElement("a");
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.append(svg);
  return link;
}

function createMetadata(metadata) {
  if (!metadata.link && !metadata.references.length && !metadata.keywords.length && !metadata.errors.length) {
    return null;
  }
  const aside = document.createElement("aside");
  aside.className = "song-metadata";
  if (metadata.link) {
    const link = createMusicLink(metadata.link);
    link.dataset.sourceLine = metadata.lines.musiclink;
    aside.append(link);
    const qr = link.querySelector(".metadata-qr");
    if (qr) {
      aside.style.setProperty("--metadata-qr-quiet-zone", qr.style.getPropertyValue("--qr-quiet-zone"));
    }
  }
  [
    ["Referências", metadata.references, "metadata-references"],
    ["Palavras-chave", metadata.keywords, "metadata-keywords"]
  ].forEach(([label, items, className]) => {
    if (!items.length) return;
    const group = document.createElement("div");
    group.className = `metadata-group ${className}`;
    group.dataset.sourceLine = metadata.lines[className === "metadata-references" ? "references" : "keywords"];
    const heading = document.createElement("strong");
    heading.textContent = `${label}:`;
    group.append(heading);
    items.forEach((item) => {
      const line = document.createElement("div");
      line.textContent = item;
      group.append(line);
    });
    aside.append(group);
  });
  metadata.errors.forEach((error) => {
    const element = metadataError(error.message);
    if (error.sourceLine) element.dataset.sourceLine = error.sourceLine;
    aside.append(element);
  });
  return aside;
}

function createPaperPage() {
  const page = document.createElement("section");
  page.className = "paper-page";
  page.setAttribute("aria-label", `Página ${preview.childElementCount + 1}`);
  preview.append(page);
  return page;
}

function pageOverflows(page) {
  return page.scrollHeight > page.clientHeight;
}

function isEmptyNewPage(page) {
  return page !== preview.firstElementChild &&
    Array.from(page.children).every((child) => child.getBoundingClientRect().height === 0);
}

function createPageSection(sectionSource, header) {
  const section = sectionSource.cloneNode(false);
  if (header) {
    section.append(header.cloneNode(true));
  }
  return section;
}

function paginateSection(sectionSource, page) {
  if (isEmptyNewPage(page)) {
    while (sectionSource.firstElementChild?.classList.contains("blank-line")) {
      sectionSource.firstElementChild.remove();
    }
  }
  page.append(sectionSource);
  if (!pageOverflows(page)) {
    return { page, pendingBreak: false };
  }
  page.removeChild(sectionSource);

  const header = sectionSource.querySelector(".section-header");
  const lines = Array.from(sectionSource.querySelectorAll(".song-line"));
  if (!lines.length) {
    page = createPaperPage();
    page.append(sectionSource);
    return { page, pendingBreak: false };
  }
  let section = createPageSection(sectionSource, header);
  page.append(section);
  let hasLinesOnPage = false;
  let pendingBreak = false;

  lines.forEach((line) => {
    const blank = line.classList.contains("blank-line");
    if (pendingBreak) {
      if (blank) return;
      if (!hasLinesOnPage) section.remove();
      page = createPaperPage();
      section = createPageSection(sectionSource, hasLinesOnPage ? null : header);
      page.append(section);
      hasLinesOnPage = false;
      pendingBreak = false;
    }
    if (blank && isEmptyNewPage(page)) {
      return;
    }
    section.append(line);
    if (!pageOverflows(page)) {
      if (!blank) hasLinesOnPage = true;
      return;
    }

    section.removeChild(line);
    if (blank) {
      pendingBreak = true;
      return;
    }
    if (hasLinesOnPage) {
      page = createPaperPage();
      section = createPageSection(sectionSource, null);
    } else {
      section.remove();
      page = createPaperPage();
      section = createPageSection(sectionSource, header);
    }
    page.append(section);
    section.append(line);
    hasLinesOnPage = true;
  });
  return { page, pendingBreak };
}

function createDictionaryPage(page, heading, gridSource) {
  const section = document.createElement("section");
  section.className = "dictionary-section";
  if (heading) {
    section.append(heading.cloneNode(true));
  }
  const grid = document.createElement("div");
  grid.className = "dictionary-grid";
  if (gridSource.dataset.sourceLine) grid.dataset.sourceLine = gridSource.dataset.sourceLine;
  section.append(grid);
  page.append(section);
  return { section, grid };
}

function paginateDictionary(sectionSource, page) {
  const heading = sectionSource.querySelector("h2");
  const gridSource = sectionSource.querySelector(".dictionary-grid");
  const cards = Array.from(gridSource.children);
  let dictionary = createDictionaryPage(page, heading, gridSource);
  let pendingBreak = false;
  if (pageOverflows(page)) {
    dictionary.section.remove();
    page = createPaperPage();
    dictionary = createDictionaryPage(page, heading, gridSource);
  }

  cards.forEach((card) => {
    const blank = card.classList.contains("dictionary-blank");
    if (pendingBreak) {
      if (blank) return;
      page = createPaperPage();
      dictionary = createDictionaryPage(page, heading, gridSource);
      pendingBreak = false;
    }
    if (blank && isEmptyNewPage(page)) {
      return;
    }
    dictionary.grid.append(card);
    if (!pageOverflows(page)) {
      return;
    }

    dictionary.grid.removeChild(card);
    if (dictionary.grid.childElementCount === 0) {
      dictionary.section.remove();
    }
    if (blank) {
      pendingBreak = true;
      return;
    }
    page = createPaperPage();
    dictionary = createDictionaryPage(page, heading, gridSource);
    dictionary.grid.append(card);
  });
  return { page, pendingBreak };
}

function paginate(content, title, metadata, showTitle, showPageNumber, showFooter) {
  preview.replaceChildren();
  let page = createPaperPage();
  let pendingBreak = false;
  let manualBreakLines = [];
  let pendingFills = [];
  const pageBreakTargets = new Map();
  const hasPageContent = (currentPage) =>
    Boolean(currentPage.textContent.trim() || currentPage.querySelector("img, svg"));

  const metadataElement = createMetadata(metadata);
  if (metadataElement && !content.querySelector(".paper-title")) {
    page.append(metadataElement);
    if (pageOverflows(page)) {
      metadataElement.replaceChildren(metadataError("Os metadados não cabem na página. Reduza seu conteúdo."));
    }
  }
  Array.from(content.childNodes).forEach((node) => {
    if (node.classList.contains("manual-page-break")) {
      pendingFills = [];
      manualBreakLines.push(node.dataset.sourceLine);
      if (hasPageContent(page)) pendingBreak = true;
      return;
    }
    if (node.classList.contains("vertical-fill")) {
      pendingFills.push(node);
      return;
    }
    const blank = node.classList.contains("blank-line");
    if (blank && (manualBreakLines.length || pendingFills.length)) return;
    if (pendingBreak) {
      if (blank) return;
      page = createPaperPage();
      pendingBreak = false;
    }
    if (blank && isEmptyNewPage(page)) {
      return;
    }
    if (pendingFills.length) {
      if (hasPageContent(page)) {
        page.append(node);
        const overflows = pageOverflows(page);
        node.remove();
        if (overflows) page = createPaperPage();
      }
      pendingFills.forEach((fill) => page.append(fill));
      pendingFills = [];
    }
    if (node.classList.contains("paper-title") && metadataElement) {
      page.append(metadataElement);
      if (pageOverflows(page) && page.childElementCount > 1) {
        metadataElement.remove();
        page = createPaperPage();
        page.append(metadataElement);
      }
      if (pageOverflows(page)) {
        metadataElement.replaceChildren(metadataError("Os metadados não cabem na página do título. Reduza seu conteúdo."));
      }
    }
    const startPage = page;
    if (node.classList.contains("song-section")) {
      ({ page, pendingBreak } = paginateSection(node, page));
    } else if (node.classList.contains("dictionary-section")) {
      ({ page, pendingBreak } = paginateDictionary(node, page));
    } else {
      page.append(node);
      if (pageOverflows(page)) {
        page.removeChild(node);
        if (blank) {
          pendingBreak = true;
          return;
        }
        const titleMetadata = node.classList.contains("paper-title") && metadataElement;
        if (titleMetadata) metadataElement.remove();
        page = createPaperPage();
        if (titleMetadata) page.append(metadataElement);
        page.append(node);
      }
    }
    if (manualBreakLines.length) {
      let targetPage = startPage;
      while (!hasPageContent(targetPage) && targetPage.nextElementSibling) {
        targetPage = targetPage.nextElementSibling;
      }
      if (hasPageContent(targetPage)) {
        const lines = pageBreakTargets.get(targetPage) || [];
        lines.push(...manualBreakLines);
        pageBreakTargets.set(targetPage, lines);
        manualBreakLines = [];
      }
    }
  });

  const pages = Array.from(preview.querySelectorAll(".paper-page"));
  pages.forEach((currentPage) => {
    const fills = Array.from(currentPage.querySelectorAll(":scope > .vertical-fill"));
    if (!fills.length) return;
    const last = currentPage.lastElementChild;
    const bounds = currentPage.getBoundingClientRect();
    const style = getComputedStyle(currentPage);
    const scale = bounds.width / parseFloat(style.width);
    const bottom = bounds.bottom - parseFloat(style.paddingBottom) * scale;
    const available = (bottom - last.getBoundingClientRect().bottom) / scale;
    fills.forEach((fill) => {
      fill.style.height = `${Math.max(0, available) / fills.length}px`;
    });
  });
  pageBreakTargets.forEach((lines, targetPage) => {
    lines.forEach((line) => {
      const marker = document.createElement("span");
      marker.hidden = true;
      marker.dataset.sourceLine = line;
      marker.dataset.pageBreakTarget = "";
      targetPage.append(marker);
    });
  });
  const hasVisibleContent = pages.some((currentPage) =>
    currentPage.textContent.trim() || currentPage.querySelector("img, svg"));
  if (!hasVisibleContent) return;
  if (!showTitle && !showPageNumber && !showFooter) return;
  pages.forEach((currentPage, index) => {
    if (showTitle || showPageNumber) {
      const header = document.createElement("header");
      header.className = "paper-page-header";
      if (showTitle) {
        const name = document.createElement("span");
        name.className = "paper-page-header-title";
        name.textContent = title;
        header.append(name);
      }
      if (showPageNumber) {
        const number = document.createElement("span");
        number.className = "paper-page-number";
        number.append(textNode(String(index + 1)));
        const total = document.createElement("small");
        total.textContent = `/${pages.length}`;
        number.append(total);
        header.append(number);
      }
      currentPage.prepend(header);
    }
    if (showFooter) {
      const footer = document.createElement("footer");
      footer.className = "paper-page-footer";
      footer.setAttribute("aria-label", "Rodapé chordsty");
      const brand = document.createElement("a");
      brand.className = "paper-page-footer-brand";
      brand.href = "https://douglas-joziel.github.io/chordsty/";
      brand.target = "_blank";
      brand.rel = "noopener noreferrer";
      brand.setAttribute("aria-label", "Acessar chordsty");
      const mark = document.createElement("span");
      mark.className = "paper-page-footer-mark";
      mark.setAttribute("aria-hidden", "true");
      const markText = document.createElement("span");
      markText.textContent = "c.";
      mark.append(markText);
      const brandName = document.createElement("span");
      brandName.className = "paper-page-footer-name";
      brandName.textContent = "chordsty";
      brand.append(mark, brandName);
      footer.append(brand);
      currentPage.append(footer);
    }
  });
}

function updateSyllableDashes() {
  preview.querySelectorAll(".syllable-dashes").forEach((container) => {
    const writtenHyphen = container.parentElement.querySelector(".syllable-hyphen");
    if (writtenHyphen) writtenHyphen.classList.remove("syllable-hyphen-visible");
    const row = container.firstElementChild;
    const dashWidth = row.firstElementChild.getBoundingClientRect().width;
    const space = document.createElement("span");
    space.textContent = " ";
    space.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    row.append(space);
    const spaceWidth = space.getBoundingClientRect().width;
    space.remove();
    if (!dashWidth || !spaceWidth) {
      return;
    }
    const width = container.getBoundingClientRect().width;
    const hideDashes = container.classList.contains("syllable-dashes-auto") && width + 0.5 < dashWidth;
    row.style.visibility = hideDashes ? "hidden" : "";
    if (writtenHyphen) writtenHyphen.classList.toggle("syllable-hyphen-visible", hideDashes);
    const count = Math.max(1, Math.round((width - spaceWidth) / (dashWidth + spaceWidth)));
    while (row.children.length < count) {
      row.append(row.firstElementChild.cloneNode(true));
    }
    while (row.children.length > count) {
      row.lastElementChild.remove();
    }
  });
}

const measuredTieSelector = ".rhythm-tie-line, .song-line.rhythm-only .rhythm-tie";
const tieObserver = new ResizeObserver(updateTies);

function updateTies() {
  preview.querySelectorAll(measuredTieSelector).forEach((tie) => {
    const heads = tie.querySelectorAll(".rhythm-notehead");
    const arc = tie.querySelector(":scope > svg");
    if (heads.length < 2) {
      if (tie.classList.contains("rhythm-tie-line")) arc.style.display = "none";
      return;
    }
    const bounds = tie.getBoundingClientRect();
    const first = heads[0].getBoundingClientRect();
    const last = heads[heads.length - 1].getBoundingClientRect();
    if (!bounds.width || !first.width || !last.width) return;
    arc.style.display = "";
    arc.style.left = `${((first.left + first.right) / 2 - bounds.left) / bounds.width * 100}%`;
    arc.style.width = `${((last.left + last.right - first.left - first.right) / 2) / bounds.width * 100}%`;
  });
}

window.addEventListener("beforeprint", () => {
  preview.classList.add("is-preparing-print");
  updateTies();
});
window.addEventListener("afterprint", () => {
  preview.classList.remove("is-preparing-print");
  updateTies();
});
window.matchMedia("print").addEventListener("change", updateTies);

function render(sourceText) {
  const normalizedSource = sourceText.replace(/\r\n/g, "\n");
  const trailingWhitespaceStart = normalizedSource.search(/\s*$/);
  const frontMatter = settingsFrontMatterMetrics(normalizedSource);
  const commentedLines = normalizedSource.split("\n").map((line) => {
    const comment = analyzeComment(line);
    return comment.index >= 0 && !line.slice(0, comment.index).trim();
  });
  const maskedSource = maskComments(normalizedSource);
  const scoreSettings = applyScoreSettings(maskedSource);
  const useAccidentalSvgs = !scoreSettings.error && scoreSettings.settings.useAccidentalSvgs;
  ["--score-chord-font", "--font-scale"].forEach((name) => {
    const value = preview.style.getPropertyValue(name);
    if (value) chordListPopup.style.setProperty(name, value);
    else chordListPopup.style.removeProperty(name);
  });
  const normalized = maskedSource.replace(
    /\\chorddiagram\s*\[[^\[\]]*\]\s*\{(?:[^{}]|\{[^{}]*\})*\}/g,
    (command) => command.replace(/\n/g, " ")
  ).replace(
    /\\(?:references|keywords)\s*\{[^{}]*\}/g,
    (command) => command.replace(/\n/g, " ")
  );
  const lines = normalized.split("\n");
  let originalOffset = 0;
  let originalLine = 1;
  const sourceLines = lines.map((line) => {
    const sourceLine = {
      visible: originalLine - frontMatter.lineCount,
      original: originalLine - 1,
      offset: originalOffset
    };
    const length = line.length + 1;
    originalLine += (normalizedSource.slice(originalOffset, originalOffset + length).match(/\n/g) || []).length;
    originalOffset += length;
    return sourceLine;
  });
  let title = "";
  let description = "";
  let section = null;
  let dictionary = null;
  let imageBlock = null;
  let titleBlock = null;
  let descriptionBlock = null;
  const blocks = [];
  const metadata = { link: "", references: [], keywords: [], errors: [], lines: {} };
  if (scoreSettings.error) metadata.errors.push({ message: scoreSettings.error });
  const content = document.createDocumentFragment();

  lines.forEach((maskedLine, lineIndex) => {
    const { visible: sourceLine, original, offset } = sourceLines[lineIndex];
    if (offset >= trailingWhitespaceStart) return;
    if (commentedLines[original]) return;
    const line = unescapePercents(normalizedSource.slice(offset, offset + maskedLine.length)
      .split("\n").flatMap((part) => {
        const comment = analyzeComment(part);
        const content = comment.index < 0 ? part : part.slice(0, comment.index);
        return comment.index >= 0 && !content.trim() ? [] : [content];
      }).join(" "));
    const trimmed = line.trim();
    if (lineIndex < frontMatter.lineCount || /^\\settings\b/.test(trimmed)) return;
    if (imageBlock) {
      if (trimmed === "\\endimage") {
        if (!imageBlock.options) {
          imageBlock.options = { error: "Opções de imagem inválidas. Use o botão de imagem para configurá-la." };
        }
        imageBlock = null;
      } else if (trimmed) {
        const fileMatch = trimmed.match(/^\\imagefile\[([^\]]*)\]$/);
        if (fileMatch && !imageBlock.options) {
          imageBlock.options = parseImageOptions(fileMatch[1]);
        } else if (!imageBlock.options || !imageBlock.options.error) {
          imageBlock.options = { error: "O ambiente de imagem deve conter apenas um comando \\imagefile." };
        }
      }
      return;
    }
    if (trimmed === "\\newpage" || trimmed === "\\vfill") {
      const isPageBreak = trimmed === "\\newpage";
      if (section || dictionary) {
        metadata.errors.push({
          message: `${isPageBreak ? "A quebra de página" : "O espaço vertical flexível"} deve ficar fora de seções, dicionários e imagens.`,
          sourceLine
        });
      } else {
        blocks.push({ type: isPageBreak ? "newpage" : "vfill", sourceLine });
      }
      return;
    }
    if (/^\\image(?:\[|$)/.test(trimmed)) {
      const match = trimmed.match(/^\\image\[([^\]]*)\]$/);
      const options = section || dictionary
        ? { error: "O ambiente de imagem deve ficar fora de seções e dicionários." }
        : !match ? { error: "Sintaxe de imagem inválida." }
        : null;
      imageBlock = { type: "image", options, title: match ? match[1] : "", sourceLine };
      blocks.push(imageBlock);
      return;
    }
    if (trimmed === "\\endimage") {
      blocks.push({ type: "image", options: { error: "Comando \\endimage sem imagem correspondente." }, sourceLine });
      return;
    }
    const titleMatch = trimmed.match(/^\\title\{(.*)\}$/);
    const descriptionMatch = trimmed.match(/^\\description\{(.*)\}$/);
    const metadataMatch = trimmed.match(/^\\(musiclink|references|keywords)\s*\{([^{}]*)\}$/);
    const sectionMatch = trimmed.match(/^\\(verse|chorus|extra)(?:\[([^\]]*)\])?$/);
    const endMatch = trimmed.match(/^\\end(?:verse|chorus|extra)$/);
    const tempoMatch = trimmed.match(/^\\bpm\{([^{}]*)\}\{([^{}]*)\}$/);
    const transposeMatch = trimmed.match(/^\\transpose\s*\{\s*([+-]?\d+)\s*\}$/);
    const preferenceMatch = trimmed.match(/^\\(preferflats|prefersharps)$/);
    const observationMatch = trimmed.match(/^\\observation\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}$/);
    const dictionaryMatch = trimmed.match(/^\\dictionary(?:\[([^\]]*)\])?$/);
    const chordDiagramMatch = trimmed.match(/^\\chorddiagram\s*\[([^\[\]]*)\]\s*\{((?:[^{}]|\{[^{}]*\})*)\}$/);

    if (titleMatch) {
      title = titleMatch[1];
      if (!titleBlock) blocks.push(titleBlock = { type: "title" });
      titleBlock.sourceLine = sourceLine;
    } else if (descriptionMatch) {
      description = descriptionMatch[1];
      if (!descriptionBlock) blocks.push(descriptionBlock = { type: "description" });
      descriptionBlock.sourceLine = sourceLine;
    } else if (metadataMatch) {
      const [, name, value] = metadataMatch;
      metadata.lines[name] = sourceLine;
      if (name === "musiclink") {
        metadata.link = value.trim();
      } else {
        metadata[name] = value.split(/\\\\/).map((item) => item.trim()).filter(Boolean);
      }
    } else if (!section && !dictionary && /^\\(?:musiclink|references|keywords)\b/.test(trimmed)) {
      metadata.errors.push({ message: "Sintaxe de metadados inválida: use chaves para delimitar o conteúdo.", sourceLine });
    } else if (/^\\transpose\b/.test(trimmed)) {
      const semitones = transposeMatch ? Number(transposeMatch[1]) : NaN;
      if (!Number.isSafeInteger(semitones)) {
        metadata.errors.push({ message: "Transposição inválida: informe um número inteiro de semitons.", sourceLine });
      } else if (section) {
        section.lines.push({ transpose: semitones });
      } else {
        blocks.push({ type: "transpose", transpose: semitones });
      }
    } else if (/^\\(?:preferflats|prefersharps)\b/.test(trimmed)) {
      if (!preferenceMatch) {
        metadata.errors.push({ message: "Preferência de acidentes inválida: use \\preferflats ou \\prefersharps em uma linha própria.", sourceLine });
      } else if (section) {
        section.lines.push({ preferSharps: preferenceMatch[1] === "prefersharps" });
      } else {
        blocks.push({ type: "preference", preferSharps: preferenceMatch[1] === "prefersharps" });
      }
    } else if (dictionaryMatch) {
      dictionary = [];
      blocks.push({ type: "dictionary", diagrams: dictionary, title: (dictionaryMatch[1] || "").trim(), sourceLine });
    } else if (trimmed === "\\enddictionary") {
      dictionary = null;
    } else if (dictionary && chordDiagramMatch) {
      dictionary.push({ name: chordDiagramMatch[2].trim(), ...parseDiagramOptions(chordDiagramMatch[1]), sourceLine });
    } else if (dictionary && /^\\chorddiagram\b/.test(trimmed)) {
      dictionary.push({ name: "Diagrama", error: "Sintaxe de diagrama inválida.", sourceLine });
    } else if (!trimmed) {
      if (dictionary) {
        dictionary.push(null);
      } else if (section) {
        section.lines.push({ text: "" });
      } else {
        blocks.push({ type: "blank" });
      }
    } else if (sectionMatch) {
      section = { type: sectionMatch[1], mark: sectionMatch[2] || "", tempo: null, observations: [], lines: [], sourceLine, noChords: false };
      blocks.push({ type: "section", section });
    } else if (endMatch) {
      section = null;
    } else if (section && trimmed === "\\nochords") {
      section.noChords = true;
    } else if (section && tempoMatch) {
      section.tempo = { figure: tempoMatch[1].trim(), bpm: tempoMatch[2].trim(), sourceLine };
    } else if (section && observationMatch) {
      section.observations.push({ text: observationMatch[1], sourceLine });
    } else if (section && trimmed) {
      section.lines.push({ text: trimmed, sourceLine });
    }
  });

  if (imageBlock) {
    imageBlock.options = { error: "Finalize o ambiente de imagem com \\endimage." };
  }
  const meter = { top: "4", bottom: "4" };
  const transpose = { semitones: 0, preferSharps: null };
  blocks.forEach((block) => {
    if (block.type === "title" && title.trim()) {
      const titleElement = document.createElement("h1");
      titleElement.className = "paper-title";
      titleElement.textContent = title;
      titleElement.dataset.sourceLine = block.sourceLine;
      content.append(titleElement);
    } else if (block.type === "description" && description) {
      const descriptionElement = document.createElement("p");
      descriptionElement.className = "paper-description";
      descriptionElement.textContent = description.replace(/\\\\/g, "\n");
      descriptionElement.dataset.sourceLine = block.sourceLine;
      content.append(descriptionElement);
    } else if (block.type === "section") {
      appendSection(content, block.section, meter, transpose, useAccidentalSvgs);
    } else if (block.type === "transpose") {
      applyTranspose(transpose, block.transpose);
    } else if (block.type === "preference") {
      transpose.preferSharps = block.preferSharps;
    } else if (block.type === "dictionary") {
      appendDictionary(content, block.diagrams, block.title,
        scoreSettings.error ? defaultScoreSettings.fretCount : scoreSettings.settings.fretCount,
        block.sourceLine, useAccidentalSvgs);
    } else if (block.type === "image") {
      const element = createImageBlock(block.options, block.title);
      element.dataset.sourceLine = block.sourceLine;
      content.append(element);
    } else if (block.type === "blank") {
      content.append(renderLine(""));
    } else if (block.type === "newpage") {
      const marker = document.createElement("div");
      marker.className = "manual-page-break";
      marker.dataset.sourceLine = block.sourceLine;
      content.append(marker);
    } else if (block.type === "vfill") {
      const marker = document.createElement("div");
      marker.className = "vertical-fill";
      marker.dataset.sourceLine = block.sourceLine;
      content.append(marker);
    }
  });
  paginate(content, title, metadata,
    scoreSettings.error ? defaultScoreSettings.showTitle : scoreSettings.settings.showTitle,
    scoreSettings.error ? defaultScoreSettings.showPageNumber : scoreSettings.settings.showPageNumber,
    scoreSettings.error ? defaultScoreSettings.showFooter : scoreSettings.settings.showFooter);
  updateSyllableDashes();
  tieObserver.disconnect();
  preview.querySelectorAll(measuredTieSelector).forEach((tie) => tieObserver.observe(tie));
  updateTies();
}

function update() {
  const lines = source.value.split("\n");
  const chords = getChordsInOrder(source.value);
  const scoreSettings = readScoreSettings(getDocumentText());
  const useAccidentalSvgs = !scoreSettings.error && scoreSettings.settings.useAccidentalSvgs;
  const visibleLineCount = Math.max(1, lines.length);
  source.parentElement.style.setProperty("--line-number-digits", `${Math.max(3, String(visibleLineCount).length)}ch`);
  statusChords.textContent = `Acordes: ${chords.length}`;
  chordListPopup.replaceChildren();
  if (chords.length) {
    chords.forEach((chord) => {
      const entry = document.createElement("button");
      entry.className = "chord-tooltip-entry";
      entry.type = "button";
      entry.dataset.chord = chord.name;
      entry.setAttribute("aria-label", `Inserir acorde ${chord.name}`);
      const name = document.createElement("span");
      name.className = "chord-tooltip-name";
      name.append(createChordName(chord.name, useAccidentalSvgs));
      entry.append(name);
      chordListPopup.append(entry);
    });
  } else {
    const empty = document.createElement("div");
    empty.textContent = "Nenhum acorde na música.";
    chordListPopup.append(empty);
  }
  updateDocumentStatus();
  const fragment = document.createDocumentFragment();
  lines.forEach((text, index) => {
    const line = document.createElement("div");
    line.dataset.line = String(index + 1);
    if (text) appendHighlightedLine(line, text);
    else line.textContent = "\u200b";
    fragment.append(line);
  });
  editorLines.replaceChildren(fragment);
  editorLines.style.width = `${source.clientWidth}px`;
  editorLines.style.transform = `translateY(${-source.scrollTop}px)`;
  render(getDocumentText());
  updateActiveLineHighlight();
}

source.addEventListener("beforeinput", (event) => {
  if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
    if (!event.cancelable) return;
    event.preventDefault();
    moveEditorHistory(event.inputType === "historyUndo" ? -1 : 1);
    return;
  }
  const simpleEdit = ["insertText", "deleteContentBackward", "deleteContentForward"].includes(event.inputType);
  mergeNextEdit = Boolean(simpleEdit && editGroup && editGroup.type === event.inputType &&
    event.timeStamp - editGroup.time < 1000 && source.selectionStart === source.selectionEnd &&
    source.selectionStart === editGroup.caret && settingsPrefix === editGroup.prefix);
  editorHistory[editorHistoryIndex] = editorSnapshot();
});
source.addEventListener("input", (event) => {
  if (!historyInput) {
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
      moveEditorHistory(event.inputType === "historyUndo" ? -1 : 1, false);
      return;
    }
    const parts = splitSettingsDocument(source.value);
    if (parts.prefix) {
      const start = Math.max(0, source.selectionStart - parts.originalPrefixLength);
      const end = Math.max(0, source.selectionEnd - parts.originalPrefixLength);
      settingsPrefix = parts.prefix;
      source.value = parts.body;
      source.setSelectionRange(start, end);
      mergeNextEdit = false;
    }
    recordEditorChange();
    editGroup = ["insertText", "deleteContentBackward", "deleteContentForward"].includes(event.inputType)
      ? { type: event.inputType, time: event.timeStamp, caret: source.selectionStart, prefix: settingsPrefix }
      : null;
  }
  update();
});
source.addEventListener("scroll", () => {
  editorLines.style.transform = `translateY(${-source.scrollTop}px)`;
  updateActiveLineHighlight();
});
for (const eventName of ["click", "keyup", "select", "focus"]) {
  source.addEventListener(eventName, updateActiveLineHighlight);
}
source.addEventListener("blur", () => {
  activeLineHighlight.style.display = "none";
});
source.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    const start = source.selectionStart;
    const end = source.selectionEnd;
    editGroup = null;
    mergeNextEdit = false;
    editorHistory[editorHistoryIndex] = editorSnapshot();
    source.setRangeText("  ", start, end, "end");
    recordEditorChange();
    historyInput = true;
    source.dispatchEvent(new Event("input", { bubbles: true }));
    historyInput = false;
    return;
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey &&
      (event.key.toLowerCase() === "z" || (!event.shiftKey && event.key.toLowerCase() === "y"))) {
    event.preventDefault();
    moveEditorHistory(event.shiftKey || event.key.toLowerCase() === "y" ? 1 : -1);
  }
});
new ResizeObserver(() => {
  editorLines.style.width = `${source.clientWidth}px`;
  update();
}).observe(source);
const initialDocument = splitSettingsDocument(newSongTemplate);
settingsPrefix = initialDocument.prefix;
source.value = initialDocument.body;
editorHistory = [editorSnapshot()];
update();
setupImageEditor();
setupFileActions();
function resetEditorScrollPosition() {
  source.setSelectionRange(0, 0);
  source.scrollTop = 0;
  editorLines.scrollTop = 0;
  editorLines.style.transform = "translateY(0px)";
  activeLineHighlight.scrollTop = 0;
  updateActiveLineHighlight();
}

resetEditorScrollPosition();
window.addEventListener("pageshow", () => {
  requestAnimationFrame(() => requestAnimationFrame(resetEditorScrollPosition));
}, { once: true });

document.fonts.addEventListener("loadingdone", (event) => {
  const result = readScoreSettings(getDocumentText());
  const settings = result.error ? defaultScoreSettings : result.settings;
  const selected = [settings.font, settings.chordFont];
  if (event.fontfaces.some((face) => selected.includes(face.family.replace(/^["']|["']$/g, "")))) {
    render(getDocumentText());
  }
});
