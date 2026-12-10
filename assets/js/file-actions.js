const scoreFonts = {
  "Arvo": '"Arvo", serif',
  "Besley": '"Besley", serif',
  "Bitter": '"Bitter", serif',
  "Caveat": '"Caveat", cursive',
  "Courier Prime": '"Courier Prime", monospace',
  "DM Sans": '"DM Sans", sans-serif',
  "Fira Code": '"Fira Code", monospace',
  "Fira Sans": '"Fira Sans", sans-serif',
  "IBM Plex Mono": '"IBM Plex Mono", monospace',
  "Inter": '"Inter", sans-serif',
  "JetBrains Mono": '"JetBrains Mono", monospace',
  "Kalam": '"Kalam", cursive',
  "Lato": '"Lato", sans-serif',
  "Libre Baskerville": '"Libre Baskerville", serif',
  "Lora": '"Lora", serif',
  "Mansalva": '"Mansalva", cursive',
  "Newsreader": '"Newsreader", serif',
  "Patrick Hand": '"Patrick Hand", cursive',
  "Roboto Slab": '"Roboto Slab", serif',
  "Source Serif 4": '"Source Serif 4", serif'
};
const defaultScoreSettings = {
  text: "#20242a", chord: "#e6532d", font: "Source Serif 4", chordFont: "Kalam", fretCount: 4,
  showTitle: true, showPageNumber: true, showFooter: true, capoNumbering: "arabic",
  instrumentType: "violao", useAccidentalSvgs: false
};
const basicSongTemplate = String.raw`\title{TÍTULO DA MÚSICA}
\description{Artista}

\verse[A]
\chord{C}Letra do verso aqui
\endverse

\chorus[REFRÃO]
\chord{G}Letra do refrão aqui
\endchorus`;
const newSongTemplate = String.raw`\title{ASA BRANCA}
\description{Luiz Gonzaga & Humberto Teixeira}
\musiclink{https://example.com/asa-branca}
\keywords{
  Baião\\
  Nordeste\\
  Clássico Brasileiro
}

\extra[INTRODUÇÃO]
\observation{\bpm{\quarter}{96}}
\meter{2}{4} \chord{G}\quarter \quarter \singlebar \chord{C}\quarter \quarter \singlebar \chord{G/B}\eighth\dot \sixteenth \songspace \chord{D7}\quarter \singlebar \chord{G}\quarter \restquarter \doublebar
\endextra

\verse[A]
\chord{G}Quando olhei a \chord{G7}terra ardendo
\chord{C}Qual fogueira de São \chord{G}João
Eu pergun\chord{G7}tei a Deus do \chord{C}céu, ai
\chord{C#°}Por que ta\chord{G/D}manha judia\chord{D7}ção \chord{G} \doublebar
\endverse

\chorus[REFRÃO]
\chord{G}Hoje longe, \chord{G7}muitas léguas
\chord{C}Numa triste soli\chord{G}dão
Espero a \chord{G7}chuva cair de \chord{C}novo
\chord{C#°}Pra mim vor\chord{G/D}tar pro meu ser\chord{D7}tão \chord{G} \doublebar
\endchorus

\extra[FINAL] 
\specialbar \chord{C}\eighth\dot \sixteenth \songspace \quarter \singlebar \chord{C#°}\quarter \chord{G/D}\eighth \resteighth \singlebar \chord{D7}\tuplet{3}{\eighth \eighth \eighth} \songspace \quarter \singlebar \chord{G\ext{6}{9}}\fermata{\half} \finalbar \observation{\textbox{FIM}}
\endextra

\dictionary[DICIONÁRIO DE ACORDES]
\chorddiagram[instrument=guitar,frets={3,2,0,0,0,3},notes={G,B,D,G,B,G}]{G}
\chorddiagram[instrument=guitar,frets={-1,3,2,0,1,0},notes={X,C,E,G,C,E}]{C}
\chorddiagram[instrument=guitar,frets={-1,2,0,0,3,3},notes={X,B,D,G,D,G}]{G/B}
\chorddiagram[instrument=guitar,frets={-1,-1,0,2,1,2},notes={X,X,D,A,C,F#}]{D7}
\chorddiagram[instrument=guitar,frets={3,2,0,0,0,1},notes={G,B,D,G,B,F}]{G7}
\chorddiagram[instrument=guitar,frets={-1,4,2,0,2,0},notes={X,C#,E,G,C#,E}]{C#°}
\chorddiagram[instrument=guitar,frets={-1,-1,0,0,0,3},notes={X,X,D,G,B,G}]{G/D}
\chorddiagram[instrument=guitar,frets={-1,0,2,0,1,0},notes={X,A,E,G,C,E}]{Am7}
\chorddiagram[instrument=guitar,frets={3,2,0,2,0,0},notes={G,B,D,A,B,E}]{G\ext{6}{9}}
\enddictionary`;
const portableMarker = "% chordsty-archive-v1:";
const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];

function findSettingsFrontMatter(text) {
  return text.match(/^(---[ \t]*\r?\n)([ \t]*\\settings\b[^\r\n]*)(\r?\n---[ \t]*)(?=\r?\n|$)/);
}

function findInitialSettingsBlock(text) {
  const block = text.match(/^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?=\r?\n|$)/m);
  return block && block.index === 0 && /^[ \t]*\\settings\b/m.test(block[1]) ? block : null;
}

function splitSettingsDocument(text) {
  const block = findInitialSettingsBlock(text);
  if (!block) return { prefix: "", body: text, originalPrefixLength: 0 };
  const separator = text.slice(block[0].length).match(/^(?:\r?\n){1,2}/);
  const originalPrefix = block[0] + (separator ? separator[0] : "");
  return {
    prefix: originalPrefix,
    body: text.slice(originalPrefix.length),
    originalPrefixLength: originalPrefix.length
  };
}

function readScoreSettings(text) {
  const matches = Array.from(text.matchAll(/^[ \t]*\\settings\b[^\r\n]*(?:\r?\n|$)/gm));
  if (!matches.length) return { settings: defaultScoreSettings, range: null };
  if (matches.length !== 1) return { error: "Use apenas um comando de configurações." };
  const match = matches[0];
  const frontMatter = findSettingsFrontMatter(text);
  if (!frontMatter || match.index !== frontMatter[1].length) {
    return { error: "O comando \\settings deve ficar no bloco inicial entre linhas ---." };
  }
  const invalidSettings = "O bloco \\settings está inválido. Corrija ou remova as linhas --- no início do arquivo.";
  let settings;
  try {
    const command = match[0].replace(/\r?\n$/, "").trim();
    settings = JSON.parse(command.slice("\\settings".length));
  } catch (error) {
    return { error: invalidSettings };
  }
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return { error: invalidSettings };
  }
  const legacyRequiredKeys = [
    "text", "chord", "font", "chordFont", "fretCount", "capoNumbering",
    "instrumentType", "showTitle", "showPageNumber"
  ];
  const footerSettingsKeys = [...legacyRequiredKeys, "showFooter"];
  const requiredKeys = [...footerSettingsKeys, "useAccidentalSvgs"];
  if (Object.keys(settings).length === legacyRequiredKeys.length &&
      legacyRequiredKeys.every((key) => Object.prototype.hasOwnProperty.call(settings, key))) {
    settings = { ...settings, showFooter: true, useAccidentalSvgs: false };
  } else if (Object.keys(settings).length === footerSettingsKeys.length &&
      footerSettingsKeys.every((key) => Object.prototype.hasOwnProperty.call(settings, key))) {
    settings = { ...settings, useAccidentalSvgs: false };
  }
  if (
      Object.keys(settings).length !== requiredKeys.length ||
      requiredKeys.some((key) => !Object.prototype.hasOwnProperty.call(settings, key)) ||
      typeof settings.text !== "string" || !/^#[a-f0-9]{6}$/i.test(settings.text) ||
      typeof settings.chord !== "string" || !/^#[a-f0-9]{6}$/i.test(settings.chord) ||
      !Object.prototype.hasOwnProperty.call(scoreFonts, settings.font) ||
      typeof settings.chordFont !== "string" ||
      !Object.prototype.hasOwnProperty.call(scoreFonts, settings.chordFont) ||
      !Number.isInteger(settings.fretCount) || ![4, 5, 6].includes(settings.fretCount) ||
      typeof settings.showTitle !== "boolean" ||
      typeof settings.showPageNumber !== "boolean" ||
      typeof settings.showFooter !== "boolean" ||
      typeof settings.useAccidentalSvgs !== "boolean" ||
      !["arabic", "ordinal", "roman"].includes(settings.capoNumbering) ||
      !["violao", "cavaco", "ukulele"].includes(settings.instrumentType)) {
    return { error: invalidSettings };
  }
  return {
    settings,
    range: { start: 0, end: frontMatter[0].length },
    frontMatter: true
  };
}

function applyScoreSettings(text) {
  const result = readScoreSettings(text);
  ["--score-text-color", "--score-chord-color", "--score-font", "--score-chord-font", "--font-scale"].forEach((name) => {
    preview.style.removeProperty(name);
  });
  if (!result.error && result.range) {
    preview.style.setProperty("--score-text-color", result.settings.text);
    preview.style.setProperty("--score-chord-color", result.settings.chord);
    preview.style.setProperty("--score-font", scoreFonts[result.settings.font]);
    preview.style.setProperty("--score-chord-font", scoreFonts[result.settings.chordFont]);
    preview.style.setProperty("--font-scale", "1");
  }
  return result;
}

function referencedImages(text) {
  const ids = new Set();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    let options;
    if (/^\\imagefile\b/.test(trimmed)) {
      const match = trimmed.match(/^\\imagefile\[([^\]]*)\]$/);
      if (!match) throw new Error("Há um comando de imagem inválido no texto.");
      options = parseImageOptions(match[1]);
    }
    if (options) {
      if (options.error) throw new Error(options.error);
      ids.add(options.id);
    }
  }
  return ids;
}

function blobDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(blob);
  });
}

async function makePortableText(text) {
  const ids = referencedImages(text);
  if (!ids.size) return text;
  const images = [];
  for (const id of ids) {
    const record = await readStoredImage(id);
    if (!record || !(record.blob instanceof Blob) || !imageTypes.includes(record.blob.type)) {
      throw new Error("Uma imagem não foi encontrada ou está inválida. Selecione o arquivo novamente antes de baixar.");
    }
    images.push({ id, name: record.name || "Imagem", data: await blobDataUrl(record.blob) });
  }
  return `${text}\n${portableMarker}${JSON.stringify({ version: 1, images })}`;
}

function freshImageId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `img-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function decodePortableImage(image) {
  if (!image || typeof image !== "object" || !/^img-[a-f0-9]{32}$/.test(image.id) ||
      typeof image.name !== "string" || image.name.length > 1024 || typeof image.data !== "string") {
    throw new Error("Os dados de uma imagem do TXT são inválidos.");
  }
  const match = image.data.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[2].length % 4 !== 0) throw new Error("Os dados de uma imagem do TXT são inválidos.");
  let binary;
  try {
    binary = atob(match[2]);
  } catch (error) {
    throw new Error("Os dados de uma imagem do TXT são inválidos.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: match[1] });
  const url = URL.createObjectURL(blob);
  const element = new Image();
  element.src = url;
  try {
    await element.decode();
    if (!element.naturalWidth || !element.naturalHeight) throw new Error("Imagem sem dimensões.");
    return { id: freshImageId(), name: image.name, blob, width: element.naturalWidth, height: element.naturalHeight };
  } catch (error) {
    throw new Error("Não foi possível abrir uma imagem incluída no TXT.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function preparePortableText(text) {
  const marker = `\n${portableMarker}`;
  const index = text.lastIndexOf(marker);
  if (index < 0) return { text, records: [] };
  const content = text.slice(0, index);
  let archive;
  try {
    archive = JSON.parse(text.slice(index + marker.length));
  } catch (error) {
    throw new Error("Os dados portáteis do TXT estão corrompidos.");
  }
  if (!archive || archive.version !== 1 || !Array.isArray(archive.images)) {
    throw new Error("Os dados portáteis do TXT são inválidos ou usam uma versão não suportada.");
  }
  const ids = referencedImages(content);
  const records = [];
  const replacements = new Map();
  for (const image of archive.images) {
    if (!image || !ids.has(image.id) || replacements.has(image.id)) {
      throw new Error("As imagens incluídas no TXT não correspondem ao texto.");
    }
    const record = await decodePortableImage(image);
    replacements.set(image.id, record.id);
    records.push(record);
  }
  if (replacements.size !== ids.size) throw new Error("Uma imagem referenciada está ausente no TXT.");
  const rewritten = content.replace(/^([ \t]*\\imagefile\[id=)(img-[a-f0-9]{32})(,)/gm,
    (match, prefix, id, suffix) => `${prefix}${replacements.get(id) || id}${suffix}`);
  return { text: rewritten, records };
}

async function writeImageBatch(records) {
  if (!records.length) return;
  const database = await openImageDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction("images", "readwrite");
    records.forEach((record) => transaction.objectStore("images").add(record));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Gravação cancelada."));
  });
}

function replaceEditorRange(start, end, text) {
  source.focus();
  source.setSelectionRange(start, end);
  if (!document.execCommand("insertText", false, text)) {
    throw new Error("Não foi possível atualizar o texto do editor.");
  }
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function songFileBaseName(text) {
  const title = text.match(/^[ \t]*\\title\{(.*)\}[ \t]*$/m);
  const name = title
    ? title[1].trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "-").replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").replace(/[. ]+$/, "").toLowerCase()
    : "";
  return name || "cifra-do-chordsty";
}

function setupFontDropdown(select) {
  const dropdown = select.parentElement;
  const button = dropdown.querySelector(".settings-font-button");
  const list = dropdown.querySelector(".settings-font-list");
  const options = Array.from(select.options);
  let activeIndex = -1;

  const items = options.map((option, index) => {
    const item = document.createElement("span");
    item.id = `${list.id}-option-${index}`;
    item.className = "settings-font-option";
    item.setAttribute("role", "option");
    item.textContent = option.textContent;
    item.addEventListener("click", () => {
      if (select.selectedIndex !== index) {
        select.selectedIndex = index;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      close();
      button.focus();
    });
    item.addEventListener("mouseenter", () => setActive(index));
    list.append(item);
    return item;
  });

  function sync() {
    const selected = options[select.selectedIndex];
    button.textContent = selected ? selected.textContent : "";
    button.style.fontFamily = selected ? scoreFonts[selected.value] || "" : "";
    items.forEach((item, index) => {
      item.setAttribute("aria-selected", String(index === select.selectedIndex));
      item.style.fontFamily = scoreFonts[options[index].value] || "";
    });
    if (!list.hidden) setActive(select.selectedIndex);
  }

  function setActive(index) {
    if (index < 0 || index >= items.length) return;
    activeIndex = index;
    items.forEach((item, itemIndex) => item.classList.toggle("is-active", itemIndex === index));
    button.setAttribute("aria-activedescendant", items[index].id);
  }

  function open() {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    setActive(select.selectedIndex >= 0 ? select.selectedIndex : 0);
    items[activeIndex].scrollIntoView({ block: "nearest" });
  }

  function close() {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-activedescendant");
    items.forEach((item) => item.classList.remove("is-active"));
  }

  button.addEventListener("click", () => {
    if (list.hidden) open();
    else close();
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) open();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive(Math.max(0, Math.min(items.length - 1, activeIndex + direction)));
      items[activeIndex].scrollIntoView({ block: "nearest" });
    } else if (!list.hidden && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : items.length - 1);
      items[activeIndex].scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (list.hidden) open();
      else items[activeIndex].click();
    }
  });
  document.addEventListener("click", (event) => {
    if (!dropdown.contains(event.target)) close();
  });
  select.addEventListener("change", sync);
  sync();
  return { sync, close };
}

function setupFileActions() {
  const dialog = document.querySelector("#settings-dialog");
  const form = document.querySelector("#settings-form");
  const error = document.querySelector("#settings-error");
  const chordColor = document.querySelector("#settings-chord-color");
  const font = document.querySelector("#settings-font");
  const chordFont = document.querySelector("#settings-chord-font");
  const fretCount = document.querySelector("#settings-fret-count");
  const capoNumbering = document.querySelector("#settings-capo-numbering");
  const instrumentType = document.querySelector("#settings-instrument-type");
  const showTitle = document.querySelector("#settings-show-title");
  const showPageNumber = document.querySelector("#settings-show-page-number");
  const showFooter = document.querySelector("#settings-show-footer");
  const useAccidentalSvgs = document.querySelector("#settings-use-accidental-svgs");
  let settingsSource = "";

  const fontDropdown = setupFontDropdown(font);
  const chordFontDropdown = setupFontDropdown(chordFont);
  dialog.addEventListener("close", () => {
    fontDropdown.close();
    chordFontDropdown.close();
  });

  document.querySelector("#settings-button").addEventListener("click", () => {
    const result = readScoreSettings(getDocumentText());
    if (result.error) {
      showNotice("Não foi possível abrir as configurações", result.error);
      return;
    }
    settingsSource = getDocumentText();
    chordColor.value = result.settings.chord;
    font.value = result.settings.font;
    chordFont.value = result.settings.chordFont;
    fontDropdown.sync();
    chordFontDropdown.sync();
    fretCount.value = String(result.settings.fretCount);
    capoNumbering.value = result.settings.capoNumbering;
    instrumentType.value = result.settings.instrumentType;
    showTitle.checked = result.settings.showTitle;
    showPageNumber.checked = result.settings.showPageNumber;
    showFooter.checked = result.settings.showFooter;
    useAccidentalSvgs.checked = result.settings.useAccidentalSvgs;
    error.hidden = true;
    dialog.showModal();
  });
  document.querySelector("#settings-cancel").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (getDocumentText() !== settingsSource) {
      error.textContent = "O texto da cifra foi alterado enquanto esta janela estava aberta. Feche e tente novamente.";
      error.hidden = false;
      return;
    }
    const existing = readScoreSettings(settingsSource);
    if (existing.error) {
      error.textContent = existing.error;
      error.hidden = false;
      return;
    }
    const settings = {
      text: existing.settings.text, chord: chordColor.value, font: font.value, chordFont: chordFont.value,
      fretCount: Number(fretCount.value), capoNumbering: capoNumbering.value,
      instrumentType: instrumentType.value,
      showTitle: showTitle.checked, showPageNumber: showPageNumber.checked,
      showFooter: showFooter.checked, useAccidentalSvgs: useAccidentalSvgs.checked
    };
    const command = `\\settings${JSON.stringify(settings)}`;
    const block = `---\n${command}\n---`;
    let updatedText;
    if (existing.frontMatter) {
      updatedText = settingsSource.slice(0, existing.range.start) + block +
        settingsSource.slice(existing.range.end);
    } else {
      updatedText = block + (settingsSource ? `\n\n${settingsSource}` : "");
    }
    dialog.close();
    try {
      replaceEditorDocument(updatedText);
    } catch (failure) {
      showNotice("Não foi possível salvar as configurações", failure.message);
    }
  });

  const fileMenu = document.querySelector("#file-menu-button").closest(".tool-menu");
  fileMenu.querySelectorAll(".tool-menu-panel button").forEach((button) => {
    button.addEventListener("click", () => closeToolMenu(fileMenu));
  });
  const importDialog = document.querySelector("#import-dialog");
  const importDropzone = document.querySelector("#import-dropzone");
  let saveHandle = null;
  let documentVersion = 0;
  let cleanSource = getDocumentText();
  const draftKey = "chordsty-draft-v1";
  let draftTimer;
  let draftErrorReported = false;
  function reportDraftError(error) {
    console.error("Erro no armazenamento do rascunho:", error);
    if (!draftErrorReported) {
      draftErrorReported = true;
      showNotice("Rascunho indisponível", "Não foi possível acessar o rascunho neste navegador. Salve a música em TXT para evitar perda de dados.");
    }
  }
  function isDirty() {
    return cleanSource === null || getDocumentText() !== cleanSource;
  }
  function flushDraft() {
    clearTimeout(draftTimer);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({
        version: 1, text: getDocumentText(), name: documentFileName, clean: cleanSource
      }));
    } catch (error) {
      reportDraftError(error);
    }
  }
  function warnBeforeUnload(event) {
    flushDraft();
    event.preventDefault();
    event.returnValue = "";
  }
  function updateProtection() {
    window.removeEventListener("beforeunload", warnBeforeUnload);
    if (isDirty()) window.addEventListener("beforeunload", warnBeforeUnload);
    clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, 500);
  }
  source.addEventListener("input", updateProtection);
  source.addEventListener("document-saved", (event) => {
    cleanSource = event.detail.text;
    updateProtection();
    flushDraft();
  });
  window.addEventListener("pagehide", flushDraft);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushDraft();
  });
  function resetSavedFile(name = "Sem arquivo", baseline = "") {
    saveHandle = null;
    documentVersion++;
    savedSource = null;
    cleanSource = baseline;
    documentFileName = name;
    updateDocumentStatus();
    updateProtection();
    flushDraft();
  }
  try {
    const storedDraft = sessionStorage.getItem(draftKey);
    if (storedDraft === null) {
      if (getDocumentText() !== "") replaceEditorDocument("");
      resetSavedFile("Sem arquivo", "");
    } else {
      const pendingDraft = JSON.parse(storedDraft);
      if (!pendingDraft || pendingDraft.version !== 1 || typeof pendingDraft.text !== "string" ||
          typeof pendingDraft.name !== "string" ||
          !(typeof pendingDraft.clean === "string" || pendingDraft.clean === null)) {
        throw new Error("Rascunho inválido ou de versão não suportada.");
      }
      if (getDocumentText() !== pendingDraft.text) {
        replaceEditorDocument(pendingDraft.text);
      }
      const wasClean = pendingDraft.clean === pendingDraft.text;
      const originalName = pendingDraft.name.replace(/^Rascunho: /, "");
      const name = wasClean || originalName === "Sem arquivo"
        ? originalName : `Rascunho: ${originalName}`;
      resetSavedFile(name, wasClean ? getDocumentText() : pendingDraft.clean);
    }
  } catch (error) {
    reportDraftError(error);
    try {
      if (getDocumentText() !== "") replaceEditorDocument("");
      resetSavedFile("Sem arquivo", "");
    } catch (resetError) {
      console.error("Erro ao abrir música em branco:", resetError);
    }
  }
  document.querySelector("#import-button").addEventListener("click", () => importDialog.showModal());
  document.querySelector("#import-cancel").addEventListener("click", () => importDialog.close());
  importDropzone.addEventListener("click", () => importFile.click());
  async function importTextFile(file) {
    if (!/\.(?:txt|md|markdown)$/i.test(file.name || "")) {
      showNotice("Não foi possível importar o arquivo", "Selecione um arquivo TXT ou Markdown.");
      return;
    }
    importDialog.close();
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const original = getDocumentText();
      if (original && !(await window.showConfirm(
        "Importar arquivo",
        "O conteúdo atual do editor será substituído. Deseja continuar?",
        () => {
          if (getDocumentText() !== original) {
            const error = document.querySelector("#new-song-error");
            error.textContent = "O texto da cifra foi alterado enquanto esta janela estava aberta. Feche e tente novamente.";
            error.hidden = false;
            return false;
          }
          return true;
        }
      ))) return;
      const prepared = await preparePortableText(text);
      const parts = splitSettingsDocument(prepared.text);
      const normalized = parts.prefix + parts.body;
      const settings = readScoreSettings(normalized);
      if (settings.error) throw new Error(settings.error);
      if (getDocumentText() !== original) throw new Error("O texto mudou durante a importação. Tente novamente.");
      await writeImageBatch(prepared.records);
      if (getDocumentText() !== original) throw new Error("O texto mudou durante a importação. Tente novamente.");
      replaceEditorDocument(normalized);
      resetSavedFile(file.name, getDocumentText());
    } catch (failure) {
      console.error("Erro ao importar arquivo:", failure);
      showNotice("Não foi possível importar o arquivo", failure.message);
    }
  }
  importFile.addEventListener("change", () => {
    const file = importFile.files[0];
    importFile.value = "";
    if (file) importTextFile(file);
  });
  ["dragenter", "dragover"].forEach((name) => {
    importDropzone.addEventListener(name, (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      importDropzone.classList.add("is-dragging");
    });
  });
  importDropzone.addEventListener("dragleave", (event) => {
    if (!importDropzone.contains(event.relatedTarget)) importDropzone.classList.remove("is-dragging");
  });
  importDropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    importDropzone.classList.remove("is-dragging");
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      showNotice("Não foi possível importar o arquivo", "Solte um arquivo TXT ou Markdown por vez.");
      return;
    }
    importFile.value = "";
    importTextFile(files[0]);
  });
  importDialog.addEventListener("dragover", (event) => event.preventDefault());
  importDialog.addEventListener("drop", (event) => event.preventDefault());
  importDialog.addEventListener("close", () => importDropzone.classList.remove("is-dragging"));

  document.querySelectorAll("#menu-print, #toolbar-export-pdf").forEach((button) => {
    button.addEventListener("click", () => {
      const originalTitle = document.title;
      document.title = songFileBaseName(getDocumentText());
      try {
        window.print();
      } finally {
        document.title = originalTitle;
      }
    });
  });
  let saving = false;
  function saveFile(filename, mimeType, extension, description, createBlob, saveAs = false) {
    if (saving) return;
    saving = true;
    const text = getDocumentText();
    const version = documentVersion;
    let handlePromise = !saveAs && saveHandle ? Promise.resolve(saveHandle) : null;
    try {
      if (!handlePromise && typeof window.showSaveFilePicker === "function") {
        handlePromise = window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description, accept: { [mimeType]: [extension] } }]
        });
      }
    } catch (failure) {
      saving = false;
      console.error("Erro ao abrir a janela para salvar:", failure);
      showNotice("Não foi possível salvar o arquivo", failure.message);
      return;
    }
    void (async () => {
      try {
        const handle = handlePromise ? await handlePromise : null;
        let savedName = `${filename} (download sugerido)`;
        const blob = await createBlob(text);
        if (getDocumentText() !== text || documentVersion !== version) {
          throw new Error("O texto mudou durante a exportação. Tente novamente.");
        }
        if (handle) {
          try {
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            if (documentVersion === version) saveHandle = handle;
            savedName = handle.name || filename;
          } catch (failure) {
            if (failure && failure.name === "AbortError") throw failure;
            if (documentVersion === version) saveHandle = null;
            console.error("O navegador bloqueou a gravação no local escolhido; usando o download padrão:", failure);
            showNotice("Não foi possível salvar o arquivo", "O navegador não permitiu salvar no local escolhido. O arquivo será baixado normalmente.");
            saveBlob(blob, filename);
          }
        } else {
          if (documentVersion === version) saveHandle = null;
          saveBlob(blob, filename);
        }
        if (documentVersion === version) {
          source.dispatchEvent(new CustomEvent("document-saved", { detail: { text, name: savedName } }));
        }
      } catch (failure) {
        if (failure && failure.name === "AbortError") return;
        console.error("Erro ao salvar arquivo:", failure);
        showNotice("Não foi possível salvar o arquivo", failure.message);
      } finally {
        saving = false;
      }
    })();
  }
  function saveText(saveAs = false) {
    const filename = `${songFileBaseName(getDocumentText())}.txt`;
    saveFile(filename, "text/plain", ".txt", "Arquivo de texto", async (text) => {
      const portable = await makePortableText(text);
      return new Blob([portable], { type: "text/plain;charset=utf-8" });
    }, saveAs);
  }
  document.querySelectorAll("#save-button, #toolbar-save").forEach((button) => {
    button.addEventListener("click", () => saveText());
  });
  document.querySelector("#save-as-button").addEventListener("click", () => saveText(true));
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        event.key.toLowerCase() === "s" && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      saveText();
    }
  });
  const newSongDialog = document.querySelector("#new-song-dialog");
  const newSongTitle = document.querySelector("#new-song-title");
  const newSongMessage = document.querySelector("#new-song-message");
  const newSongError = document.querySelector("#new-song-error");
  const newSongForm = document.querySelector("#new-song-form");
  const newSongConfirm = newSongForm.querySelector('button[type="submit"]');
  let confirmationResolve = null;
  let confirmationBeforeAccept = null;

  function finishConfirmation(accepted) {
    const resolve = confirmationResolve;
    confirmationResolve = null;
    confirmationBeforeAccept = null;
    if (newSongDialog.open) newSongDialog.close();
    if (resolve) resolve(accepted);
  }

  function showConfirm(title, message, beforeAccept) {
    if (confirmationResolve) finishConfirmation(false);
    newSongTitle.textContent = title;
    newSongMessage.textContent = message;
    newSongError.textContent = "";
    newSongError.hidden = true;
    newSongConfirm.setAttribute("aria-label", title === "Nova música" ? "Criar nova música" : "Confirmar");
    return new Promise((resolve) => {
      confirmationResolve = resolve;
      confirmationBeforeAccept = beforeAccept || null;
      newSongDialog.showModal();
    });
  }

  window.showConfirm = showConfirm;
  newSongDialog.addEventListener("close", () => {
    if (confirmationResolve) finishConfirmation(false);
  });
  newSongDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishConfirmation(false);
  });
  newSongDialog.querySelector("#new-song-cancel").addEventListener("click", () => {
    finishConfirmation(false);
  });
  newSongForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (confirmationBeforeAccept && confirmationBeforeAccept() === false) return;
    finishConfirmation(true);
  });

  let newSongSource = "";
  let newSongReplacement = "";
  function prepareNewSong(replacement, message, resetMatching = false) {
    if (getDocumentText() === replacement) {
      if (!replacement || resetMatching) resetSavedFile("Sem arquivo", "");
      return;
    }
    if (!getDocumentText()) {
      try {
        replaceEditorDocument(replacement);
        resetSavedFile();
      } catch (failure) {
        showNotice("Não foi possível criar a música", failure.message);
      }
      return;
    }
    newSongSource = getDocumentText();
    newSongReplacement = replacement;
    void showConfirm("Nova música", message, () => {
      if (getDocumentText() !== newSongSource) {
        newSongError.textContent = "O texto da cifra foi alterado enquanto esta janela estava aberta. Feche e tente novamente.";
        newSongError.hidden = false;
        return false;
      }
      try {
        replaceEditorDocument(newSongReplacement);
        resetSavedFile("Sem arquivo", "");
      } catch (failure) {
        newSongError.textContent = failure.message;
        newSongError.hidden = false;
        return false;
      }
      return true;
    });
  }
  document.querySelectorAll("#new-song, #toolbar-new-song").forEach((button) => {
    button.addEventListener("click", () => {
      prepareNewSong("", "O conteúdo atual será apagado. Continuar?");
    });
  });
  document.querySelector("#new-song-basic").addEventListener("click", () => {
    prepareNewSong(basicSongTemplate, "O conteúdo atual será substituído pela estrutura básica. Continuar?", true);
  });
  document.querySelector("#new-song-template").addEventListener("click", () => {
    prepareNewSong(newSongTemplate, "O conteúdo atual será substituído pelo template. Continuar?");
  });
  const helpMenu = document.querySelector(".help-menu");
  helpMenu.querySelectorAll(".tool-menu-panel a, .tool-menu-panel button").forEach((item) => {
    item.addEventListener("click", () => closeToolMenu(helpMenu));
  });
  const aboutDialog = document.querySelector("#about-dialog");
  document.querySelector("#about-button").addEventListener("click", () => aboutDialog.showModal());
  document.querySelector("#about-close").addEventListener("click", () => aboutDialog.close());
  newSongDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finishConfirmation(false);
    }
  });
}
