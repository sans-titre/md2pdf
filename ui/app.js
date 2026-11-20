// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

const BASE = "/sans-titre.art/tampon";

const composeButton = document.getElementById("compose-button");
const manuscript = document.getElementById("manuscript");
const templateSelect = document.getElementById("template");
const titleInput = document.getElementById("meta-title");
const dateInput = document.getElementById("meta-date");
const authorInput = document.getElementById("meta-author");
const filenameInput = document.getElementById("filename");
const statusArea = document.getElementById("status");
const aboutDialog = document.getElementById("about");

document.getElementById("about-button").addEventListener("click", () => aboutDialog.showModal());

function showStatus(message, { error = false, link = null } = {}) {
  statusArea.className = error ? "status error" : "status";
  statusArea.textContent = message;
  if (link) {
    const anchor = Object.assign(document.createElement("a"), {
      href: link,
      target: "_blank",
      textContent: "Open again →",
    });
    statusArea.append(document.createElement("br"), anchor);
  }
}

function templateLabel(name) {
  return name.length <= 2 ? name.toUpperCase() : name[0].toUpperCase() + name.slice(1);
}

async function loadTemplates() {
  try {
    const response = await fetch(`${BASE}/templates`);
    const templates = await response.json();
    templateSelect.replaceChildren(
      ...templates.map((name) => new Option(templateLabel(name), name)),
    );
    if (templates.includes("report")) templateSelect.value = "report";
  } catch {
    showStatus("Could not load the template list.", { error: true });
  }
}

loadTemplates();

composeButton.addEventListener("click", async () => {
  const markdown = manuscript.value.trim();
  if (!markdown) {
    showStatus("The manuscript is empty.", { error: true });
    return;
  }
  if (!titleInput.value.trim()) {
    showStatus("The document needs a title.", { error: true });
    return;
  }

  const payload = {
    markdown,
    template: templateSelect.value,
    meta: {
      title: titleInput.value.trim(),
      date: dateInput.value.trim(),
      author: authorInput.value.trim(),
      lang: navigator.language,
    },
    filename: filenameInput.value.trim() || null,
  };

  composeButton.disabled = true;
  showStatus("Composing…");

  try {
    const response = await fetch(`${BASE}/compose`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();

    if (!response.ok || result.error) {
      showStatus(`Error: ${result.error ?? "unknown"}`, { error: true });
      return;
    }

    const link = `${BASE}/output/${encodeURIComponent(result.file)}`;
    window.open(link, "_blank");
    showStatus("PDF ready.", { link });
  } catch (err) {
    showStatus(`Network error: ${err.message}`, { error: true });
  } finally {
    composeButton.disabled = false;
  }
});
