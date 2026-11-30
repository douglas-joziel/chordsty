function analyzeComment(line) {
  const escapes = [];
  for (let index = 0; index < line.length; index++) {
    if (line[index] === "\\") {
      const link = line.slice(index).match(/^\\musiclink[ \t]*\{/);
      if (link) {
        const end = line.indexOf("}", index + link[0].length);
        index = end < 0 ? line.length : end;
      } else if (line[index + 1] === "%") {
        escapes.push(index);
        index++;
      } else if (line[index + 1] === "\\") {
        index++;
      }
    } else if (line[index] === "%") {
      return { index, escapes };
    }
  }
  return { index: -1, escapes };
}

function appendSyntaxHighlight(container, text) {
  let plainStart = 0;
  const appendToken = (start, end, className) => {
    if (plainStart < start) container.append(document.createTextNode(text.slice(plainStart, start)));
    const token = document.createElement("span");
    token.className = className;
    token.textContent = text.slice(start, end);
    container.append(token);
    plainStart = end;
  };

  for (let index = 0; index < text.length;) {
    if (text[index] === "\\") {
      if (text[index + 1] === "\\") {
        index += 2;
        continue;
      }
      const command = text.slice(index).match(/^\\[a-zA-Z]+/);
      if (command) {
        appendToken(index, index + command[0].length, "editor-command");
        index += command[0].length;
        continue;
      }
    } else if ("[]{}".includes(text[index])) {
      appendToken(index, index + 1, "editor-delimiter");
    }
    index++;
  }
  if (plainStart < text.length) container.append(document.createTextNode(text.slice(plainStart)));
}

function appendHighlightedLine(container, text) {
  const comment = analyzeComment(text);
  if (comment.index < 0) {
    appendSyntaxHighlight(container, text);
  } else {
    appendSyntaxHighlight(container, text.slice(0, comment.index));
    const commentText = document.createElement("span");
    commentText.className = "editor-comment";
    commentText.textContent = text.slice(comment.index);
    container.append(commentText);
  }
}
