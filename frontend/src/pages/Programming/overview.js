import { common, createLowlight } from "lowlight";

export const OVERVIEW_NOTE_TITLE = "SE 總覽";

const lowlight = createLowlight(common);

export function isOverviewNote(note) {
  return (note?.title ?? "").trim() === OVERVIEW_NOTE_TITLE;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function serializeHast(node) {
  if (!node) return "";

  if (node.type === "text") return escapeHtml(node.value);

  if (node.type === "element") {
    const className = node.properties?.className;
    const classAttr = className
      ? ` class="${escapeHtml(
          Array.isArray(className) ? className.join(" ") : className
        )}"`
      : "";

    const children = (node.children ?? []).map(serializeHast).join("");

    return `<${node.tagName}${classAttr}>${children}</${node.tagName}>`;
  }

  return (node.children ?? []).map(serializeHast).join("");
}

function enhanceCallouts(parsed) {
  for (const callout of parsed.querySelectorAll('[data-type="note-callout"]')) {
    const color = callout.getAttribute("data-color") || "gray";

    callout.classList.add(`note-callout-${color}`);
  }
}

function enhanceFolds(parsed) {
  for (const block of parsed.querySelectorAll('[data-type="fold-block"]')) {
    const level = Number(block.getAttribute("data-level")) || 0;

    block.classList.add("is-collapsed");
    block.setAttribute("data-open", "false");
    block.classList.toggle("is-heading", Boolean(level));

    const header =
      block.querySelector(":scope > .note-fold-header") ??
      block.querySelector(".note-fold-header");

    if (!header) continue;

    const richTitle = (block.getAttribute("data-title-html") ?? "").trim();
    const plainTitle = block.getAttribute("data-title") || " ";
    const titleHtml = richTitle || escapeHtml(plainTitle);

    const button = parsed.createElement("button");
    button.type = "button";
    button.className = "note-fold-caret";
    button.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    button.setAttribute("aria-label", "展開");
    button.setAttribute("aria-expanded", "false");

    const title = parsed.createElement("span");
    title.className = "note-fold-title note-fold-title-rich";
    title.innerHTML = titleHtml;

    header.replaceChildren(button, title);
  }
}

function unwrapInternalLinks(parsed) {
  for (const anchor of parsed.querySelectorAll('a[href^="/"]')) {
    anchor.replaceWith(...anchor.childNodes);
  }
}

function highlightCode(parsed) {
  for (const code of parsed.querySelectorAll("pre > code")) {
    const languageClass = Array.from(code.classList).find((name) =>
      name.startsWith("language-")
    );
    const language = languageClass?.slice("language-".length);

    if (!language) continue;

    try {
      const tree = lowlight.highlight(language, code.textContent ?? "");
      code.innerHTML = serializeHast(tree);
    } catch {
      // 未支援的語言保留原始文字
    }
  }
}

function wrapTables(parsed) {
  for (const table of parsed.querySelectorAll("table")) {
    if (table.parentElement?.classList.contains("tableWrapper")) continue;

    const wrapper = parsed.createElement("div");
    wrapper.className = "tableWrapper";
    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(table);
  }
}

function buildOverviewHtml(html) {
  if (!html) return "";

  const parsed = new DOMParser().parseFromString(html, "text/html");

  enhanceCallouts(parsed);
  unwrapInternalLinks(parsed);
  enhanceFolds(parsed);
  highlightCode(parsed);
  wrapTables(parsed);

  return parsed.body.innerHTML;
}

// 總覽頁的段落標題對應到哪個分類；同時談到資料結構與演算法時先不歸類，交給 h3 拆
function resolveSectionCategory(text) {
  const normalized = (text ?? "").replace(/\s+/g, " ").trim();

  if (normalized.includes("資料結構") && normalized.includes("演算法")) {
    return null;
  }

  if (normalized.startsWith("資料結構")) return "資料結構";
  if (normalized.startsWith("演算法")) return "演算法";
  if (normalized.startsWith("資料庫")) return "資料庫";
  if (normalized.startsWith("程式語言")) return "程式語言";
  if (normalized.startsWith("程式")) return "程式語言";
  if (normalized.startsWith("作業系統")) return "架構";

  return null;
}

function calloutTitle(element) {
  const body = element.querySelector(".note-callout-body") ?? element;

  return (body.textContent ?? "").replace(/\s+/g, " ").trim();
}

function flushSection(sections, section) {
  const html = section.nodes.join("").trim();

  if (!html) return;

  sections.push({
    title: section.title,
    category: section.category,
    html: buildOverviewHtml(html),
  });
}

// 依頂層 callout 切出各主題區塊（前言不列入）；區塊內若 h3 標題指向另一個分類，再往下拆一層
export function parseOverviewSections(html) {
  if (!html) return [];

  const parsed = new DOMParser().parseFromString(html, "text/html");
  const sections = [];
  let current = { title: null, category: null, nodes: [] };
  let hasCallout = false;

  for (const node of Array.from(parsed.body.childNodes)) {
    if (node.nodeType === 3) {
      if (node.textContent.trim()) {
        current.nodes.push(escapeHtml(node.textContent));
      }

      continue;
    }

    if (node.nodeType !== 1) continue;

    if (node.matches('[data-type="note-callout"]')) {
      if (hasCallout) flushSection(sections, current);
      hasCallout = true;

      const title = calloutTitle(node);
      current = {
        title,
        category: resolveSectionCategory(title),
        nodes: [],
      };
      continue;
    }

    if (hasCallout && node.tagName === "H3") {
      const heading = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      const category = resolveSectionCategory(heading);

      if (category && !current.category) {
        current.title = heading;
        current.category = category;
        continue;
      }

      if (category && current.category !== category) {
        flushSection(sections, current);
        current = { title: heading, category, nodes: [] };
        continue;
      }
    }

    current.nodes.push(node.outerHTML);
  }

  if (hasCallout) flushSection(sections, current);

  return sections;
}
