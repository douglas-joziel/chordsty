const imageCache = new Map();
let imageDatabase;

function openImageDatabase() {
  if (!imageDatabase) {
    imageDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open("chordsty-images", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("images", { keyPath: "id" });
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("O armazenamento de imagens está bloqueado."));
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          imageDatabase = null;
        };
        resolve(request.result);
      };
    }).catch((error) => {
      imageDatabase = null;
      throw error;
    });
  }
  return imageDatabase;
}

async function readStoredImage(id) {
  const database = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("images", "readonly");
    const request = transaction.objectStore("images").get(id);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Leitura cancelada."));
  });
}

async function writeStoredImage(record) {
  const database = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("images", "readwrite");
    transaction.objectStore("images").add(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Gravação cancelada."));
  });
}

function loadStoredImage(id) {
  if (!imageCache.has(id)) {
    const entry = { status: "loading" };
    imageCache.set(id, entry);
    entry.promise = readStoredImage(id).then((record) => {
      if (!record) {
        entry.status = "error";
        entry.error = "Imagem não encontrada neste navegador. Selecione o ambiente e escolha o arquivo novamente.";
      } else {
        entry.status = "ready";
        entry.record = record;
        entry.url = URL.createObjectURL(record.blob);
      }
    }).catch((error) => {
      console.error("Erro ao carregar imagem:", error);
      entry.status = "error";
      entry.error = "Não foi possível acessar as imagens armazenadas neste navegador.";
    }).then(() => render(getDocumentText()));
  }
  return imageCache.get(id);
}

function parseImageOptions(value) {
  const match = value.match(/^id=(img-[a-f0-9]{32}),left=(\d+),top=(\d+),right=(\d+),bottom=(\d+),scale=(\d+(?:\.\d+)?)$/);
  if (!match) return { error: "Opções de imagem inválidas. Use o botão de imagem para configurá-la." };
  const [, id, left, top, right, bottom, scale] = match;
  const options = { id, left: Number(left), top: Number(top), right: Number(right), bottom: Number(bottom), scale: Number(scale) };
  if (options.left + options.right >= 100 || options.top + options.bottom >= 100 ||
      !Number.isFinite(options.scale) || options.scale <= 0) {
    return { error: "Corte ou tamanho da imagem inválidos." };
  }
  return options;
}

function imageDimensions(options, record) {
  const naturalWidth = record.width * (100 - options.left - options.right) / 100 * 25.4 / 96;
  const naturalHeight = record.height * (100 - options.top - options.bottom) / 100 * 25.4 / 96;
  return { width: naturalWidth * options.scale, height: naturalHeight * options.scale, scale: options.scale };
}

function createImageBlock(options, title) {
  if (options.error) return metadataError(options.error);
  const entry = loadStoredImage(options.id);
  if (entry.status === "loading") {
    const loading = document.createElement("p");
    loading.textContent = "Carregando imagem...";
    return loading;
  }
  if (entry.status === "error") return metadataError(entry.error);
  const { width, height } = imageDimensions(options, entry.record);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return metadataError("Não foi possível calcular o tamanho da imagem.");
  }
  const section = document.createElement("section");
  section.className = "image-section";
  if (title) {
    const header = document.createElement("div");
    header.className = "section-header";
    const mark = document.createElement("div");
    mark.className = "section-mark";
    mark.textContent = title;
    header.append(mark);
    section.append(header);
  }
  const frame = document.createElement("div");
  frame.className = "paper-image";
  frame.style.width = `${width}mm`;
  frame.style.height = `${height}mm`;
  const image = document.createElement("img");
  image.src = entry.url;
  image.alt = entry.record.name || "Imagem da música";
  image.style.width = `${10000 / (100 - options.left - options.right)}%`;
  image.style.height = `${10000 / (100 - options.top - options.bottom)}%`;
  image.style.left = `${-100 * options.left / (100 - options.left - options.right)}%`;
  image.style.top = `${-100 * options.top / (100 - options.top - options.bottom)}%`;
  frame.append(image);
  section.append(frame);
  return section;
}

function showNotice(title, message) {
  const dialog = document.querySelector("#notice-dialog");
  document.querySelector("#notice-title").textContent = title;
  document.querySelector("#notice-message").textContent = message;
  if (!dialog.open) dialog.showModal();
}

function setupImageEditor() {
  const dialog = document.querySelector("#image-dialog");
  const noticeDialog = document.querySelector("#notice-dialog");
  const form = document.querySelector("#image-form");
  const fileInput = document.querySelector("#image-file");
  const picker = document.querySelector("#image-picker");
  const settings = document.querySelector("#image-settings");
  const dropzone = document.querySelector("#image-dropzone");
  const fileName = document.querySelector("#image-file-name");
  const saveButton = document.querySelector("#image-save");
  const controls = document.querySelector("#image-controls");
  const scaleControls = document.querySelector("#image-scale-controls");
  const previewImage = document.querySelector("#image-crop-image");
  const selection = document.querySelector("#image-crop-selection");
  const titleInput = document.querySelector("#image-title");
  const scaleInput = document.querySelector("#image-scale");
  const scaleValue = document.querySelector("#image-scale-value");
  const errorElement = document.querySelector("#image-error");
  document.querySelector("#notice-close").addEventListener("click", () => noticeDialog.close());
  const sides = ["left", "top", "right", "bottom"];
  const inputs = Object.fromEntries(sides.map((side) => [side, document.querySelector(`#image-${side}`)]));
  let state;
  let temporaryUrl = null;
  let loadVersion = 0;

  function showError(message) {
    errorElement.textContent = message;
    errorElement.hidden = !message;
  }

  function clearTemporaryUrl() {
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
    temporaryUrl = null;
  }

  function setControlsEnabled(enabled) {
    controls.disabled = !enabled;
    scaleControls.disabled = !enabled;
  }

  function values() {
    return Object.fromEntries(sides.map((side) => [side, Number(inputs[side].value)]));
  }

  function titleFromFileName(name) {
    const dot = name.lastIndexOf(".");
    const title = dot > 0 && dot < name.length - 1 ? name.slice(0, dot) : name;
    return title.trim() || "Imagem";
  }

  function updateCrop() {
    const crop = values();
    sides.forEach((side) => {
      document.querySelector(`#image-${side}-value`).textContent = `${crop[side]}%`;
      selection.style[side] = `${crop[side]}%`;
    });
    if (crop.left + crop.right >= 100 || crop.top + crop.bottom >= 100) {
      showError("O corte precisa deixar uma parte visível da imagem.");
      return;
    }
    if (!state.record) return;
    const scale = Number(scaleInput.value);
    const natural = imageDimensions({ ...crop, scale: 1 }, state.record);
    const maximum = Math.min(160 / natural.width, (titleInput.value.trim() ? 235 : 245) / natural.height);
    scaleInput.max = String(Math.max(2, Math.ceil(maximum * 1000) / 1000, scale));
    scaleValue.textContent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(scale);
    if (!titleInput.value.trim()) {
      showError("Informe um título para a imagem.");
    } else if (titleInput.value.includes("]")) {
      showError("O título não pode conter o caractere ].");
    } else {
      showError("");
    }
  }

  function showImage(record, url, options) {
    state.record = record;
    previewImage.src = url;
    picker.hidden = true;
    settings.hidden = false;
    saveButton.hidden = false;
    setControlsEnabled(true);
    fileName.textContent = record.name || "Imagem selecionada";
    sides.forEach((side) => { inputs[side].value = options ? options[side] : 0; });
    const scale = options ? imageDimensions(options, record).scale : 1;
    scaleInput.max = String(Math.max(2, scale));
    scaleInput.value = String(scale);
    updateCrop();
  }

  function currentImageRange() {
    const pattern = /^[ \t]*\\image\[([^\]\r\n]*)\][ \t]*\r?\n(?:[ \t]*\r?\n)*[ \t]*\\imagefile\[([^\]\r\n]*)\][ \t]*\r?\n(?:[ \t]*\r?\n)*[ \t]*\\endimage[ \t]*$/gm;
    for (const match of source.value.matchAll(pattern)) {
      if (source.selectionStart >= match.index && source.selectionEnd <= match.index + match[0].length) {
        return {
          start: match.index, end: match.index + match[0].length,
          title: match[1],
          options: parseImageOptions(match[2])
        };
      }
    }
    return null;
  }

  function insideSection(position) {
    let active = false;
    for (const line of source.value.slice(0, position).split("\n")) {
      const text = line.trim();
      if (/^\\(?:verse|chorus|extra|dictionary|image)(?:\[.*\])?$/.test(text)) active = true;
      if (/^\\end(?:verse|chorus|extra|dictionary|image)$/.test(text)) active = false;
    }
    return active;
  }

  document.querySelector("#image-button").addEventListener("click", async () => {
    const range = currentImageRange();
    if (!range && (source.selectionStart !== source.selectionEnd || insideSection(source.selectionStart))) {
      showNotice(
        "Local inválido",
        "Posicione o cursor fora de versos, refrões, seções e dicionários para inserir uma imagem."
      );
      return;
    }
    state = { start: range ? range.start : source.selectionStart, end: range ? range.end : source.selectionEnd, source: source.value, record: null, id: null };
    const version = ++loadVersion;
    fileInput.value = "";
    fileName.textContent = "";
    titleInput.value = range ? range.title : "";
    clearTemporaryUrl();
    picker.hidden = false;
    settings.hidden = true;
    saveButton.hidden = true;
    setControlsEnabled(false);
    showError("");
    document.querySelector("#image-dialog-title").textContent = range ? "Editar imagem" : "Inserir imagem";
    saveButton.setAttribute("aria-label", range ? "Salvar alterações" : "Inserir imagem");
    dialog.showModal();
    if (range && !range.options.error) {
      const entry = loadStoredImage(range.options.id);
      if (entry.promise) await entry.promise;
      if (version !== loadVersion || !dialog.open) return;
      if (entry.status === "ready") {
        state.id = range.options.id;
        if (!titleInput.value.trim()) {
          titleInput.value = titleFromFileName(entry.record.name || "");
        }
        showImage(entry.record, entry.url, range.options);
      } else {
        showError(entry.error);
      }
    } else if (range) {
      showError(range.options.error);
    }
  });

  async function loadImageFile(file) {
    const version = ++loadVersion;
    if (!["image/png", "image/jpeg", "image/gif"].includes(file.type)) {
      showError("Selecione uma imagem JPG, PNG ou GIF.");
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      if (version !== loadVersion || !dialog.open) {
        URL.revokeObjectURL(url);
        return;
      }
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Imagem sem dimensões.");
      clearTemporaryUrl();
      temporaryUrl = url;
      state.id = null;
      titleInput.value = titleFromFileName(file.name);
      showImage({ blob: file, name: file.name, width: image.naturalWidth, height: image.naturalHeight }, url);
    } catch (error) {
      URL.revokeObjectURL(url);
      if (version !== loadVersion || !dialog.open) return;
      console.error("Erro ao abrir imagem:", error);
      showError("Não foi possível abrir a imagem selecionada.");
    }
  }

  dropzone.addEventListener("click", () => fileInput.click());
  document.querySelector("#image-replace").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (file) loadImageFile(file);
  });
  ["dragenter", "dragover"].forEach((name) => {
    dropzone.addEventListener(name, (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      dropzone.classList.add("is-dragging");
    });
  });
  dropzone.addEventListener("dragleave", (event) => {
    if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove("is-dragging");
  });
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    dropzone.classList.remove("is-dragging");
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      showError("Solte uma imagem por vez.");
      return;
    }
    fileInput.value = "";
    loadImageFile(files[0]);
  });
  dialog.addEventListener("dragover", (event) => event.preventDefault());
  dialog.addEventListener("drop", (event) => {
    event.preventDefault();
    showError(state.record ? "Use Trocar imagem para selecionar outro arquivo." : "Solte a imagem na área indicada.");
  });

  sides.forEach((side) => inputs[side].addEventListener("input", updateCrop));
  scaleInput.addEventListener("input", () => {
    scaleInput.value = String(Number(Number(scaleInput.value).toFixed(6)));
    updateCrop();
  });
  titleInput.addEventListener("input", updateCrop);
  document.querySelector("#image-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    loadVersion++;
    dropzone.classList.remove("is-dragging");
    clearTemporaryUrl();
    source.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.record) {
      showError("Selecione uma imagem antes de continuar.");
      return;
    }
    const crop = values();
    const title = titleInput.value.trim();
    const scale = Number(scaleInput.value);
    if (crop.left + crop.right >= 100 || crop.top + crop.bottom >= 100) {
      showError("O corte precisa deixar uma parte visível da imagem.");
      return;
    }
    if (!title) {
      showError("Informe um título para a imagem.");
      return;
    }
    if (title.includes("]")) {
      showError("O título não pode conter o caractere ].");
      return;
    }
    const dimensions = imageDimensions({ ...crop, scale }, state.record);
    if (!Number.isFinite(scale) || scale < 0.000001) {
      showError("Informe uma escala maior ou igual a 0,000001.");
      return;
    }
    if (!Number.isFinite(dimensions.width) || !Number.isFinite(dimensions.height) ||
        dimensions.width <= 0 || dimensions.height <= 0) {
      showError("Não foi possível calcular o tamanho da imagem.");
      return;
    }
    if (source.value !== state.source) {
      showError("O texto da cifra foi alterado enquanto esta janela estava aberta. Feche e tente novamente.");
      return;
    }
    const editingState = state;
    saveButton.disabled = true;
    try {
      if (!state.id) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const id = `img-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
        const record = { ...state.record, id };
        await writeStoredImage(record);
        imageCache.set(id, { status: "ready", record, url: URL.createObjectURL(record.blob) });
        if (state !== editingState || !dialog.open) return;
        state.id = id;
      }
      if (source.value !== state.source || !dialog.open) {
        if (dialog.open) {
          showError("O texto da cifra foi alterado enquanto esta janela estava aberta. Feche e tente novamente.");
        }
        return;
      }
      const before = state.start > 0 && source.value[state.start - 1] !== "\n" ? "\n" : "";
      const after = state.end < source.value.length && source.value[state.end] !== "\n" ? "\n" : "";
      const command = `\\image[${title}]\n\\imagefile[id=${state.id},left=${crop.left},top=${crop.top},right=${crop.right},bottom=${crop.bottom},scale=${scale}]\n\\endimage`;
      dialog.close();
      source.focus();
      source.setSelectionRange(state.start, state.end);
      if (!document.execCommand("insertText", false, before + command + after)) {
        showNotice("Não foi possível inserir a imagem", "O editor não aceitou o comando de imagem.");
        return;
      }
    } catch (error) {
      console.error("Erro ao salvar imagem:", error);
      showError("Não foi possível salvar a imagem no navegador. Verifique o espaço disponível e as permissões.");
    } finally {
      saveButton.disabled = false;
    }
  });
}
