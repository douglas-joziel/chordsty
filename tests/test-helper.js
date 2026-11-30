(() => {
  function createRunner(result) {
    let assertions = 0;

    return {
      assert(condition, message) {
        assertions++;
        if (!condition) throw new Error(message);
      },
      finish(error) {
        if (error) {
          result.textContent = typeof error === "string"
            ? error
            : error.stack || error.message || String(error);
          result.dataset.status = "failed";
          return;
        }
        result.textContent = `${assertions} verificações aprovadas.`;
        result.dataset.status = "passed";
      },
      get assertions() { return assertions; }
    };
  }

  async function waitFor(check, {
    attempts = 100,
    interval = 20,
    timeoutMessage = "Tempo esgotado durante o teste."
  } = {}) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
    throw new Error(timeoutMessage);
  }

  function setText(source, text, win = source.ownerDocument.defaultView) {
    win.replaceEditorDocument(text);
  }

  window.TestHelper = { createRunner, setText, waitFor };
})();
