// Fractal Library: the page's behaviour. Talks to the server in server.js.

// Link to the installer, e.g. your GitHub release. Leave "" to hide the button.
const APP_DOWNLOAD_URL = "";

const $ = id => document.getElementById(id);
let courses = [];
let chosenText = "";
let newId = "";

// ---- Showing the courses ------------------------------------------------------

async function loadCourses() {
  try {
    const res = await fetch("/api/courses");
    if (!res.ok) throw new Error();
    courses = await res.json();
    fillSubjects();
    render();
  } catch {
    showMessage($("listMsg"), "Could not load the courses. Please refresh the page.", "error");
  }
}

function fillSubjects() {
  const current = $("subject").value;
  const subjects = [...new Set(courses.map(c => c.category).filter(Boolean))].sort();
  $("subject").replaceChildren(new Option("All subjects", ""), ...subjects.map(s => new Option(s, s)));
  $("subject").value = subjects.includes(current) ? current : "";
}

function render() {
  const q = $("search").value.trim().toLowerCase();
  const subject = $("subject").value;
  const sort = $("sort").value;

  let list = courses.filter(c =>
    (!subject || c.category === subject) &&
    (!q || [c.title, c.category, c.uploader, c.description].join(" ").toLowerCase().includes(q)));

  if (sort === "popular") list.sort((a, b) => b.downloads - a.downloads);
  else if (sort === "name") list.sort((a, b) => a.title.localeCompare(b.title));
  else list.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

  $("count").textContent = courses.length ? `(${list.length})` : "";
  $("grid").replaceChildren(...list.map(courseCard));
  showMessage($("listMsg"),
    !courses.length ? "No courses yet. Be the first to upload one!" :
    !list.length ? "No courses match your search." : "");
}

function courseCard(c) {
  // textContent everywhere: names and titles come from other people.
  const card = $("courseTpl").content.firstElementChild.cloneNode(true);
  card.querySelector(".subject").textContent = c.category || "";
  card.querySelector(".level").textContent = c.level || "";
  card.querySelector(".title").textContent = c.title;
  card.querySelector(".desc").textContent = c.description || "No description.";
  card.querySelector(".stats").textContent = [
    plural(c.modules, "module"), plural(c.decks, "deck"), plural(c.cards, "card"), size(c.size)
  ].join(" · ");

  const by = card.querySelector(".by");
  const name = document.createElement("b");
  name.textContent = c.uploader;
  by.append("Shared by ", name, ` · ${when(c.uploadedAt)} · ${plural(c.downloads, "download")}`);

  const link = card.querySelector(".download");
  link.href = `/api/courses/${encodeURIComponent(c.id)}/download`;
  link.setAttribute("aria-label", `Download ${c.title}`);
  link.addEventListener("click", () => { c.downloads++; setTimeout(render, 300); });

  if (c.id === newId) card.classList.add("new");
  return card;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const size = bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
function when(date) {
  const days = Math.floor((Date.now() - new Date(date)) / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// ---- Uploading -------------------------------------------------------------------

// The title is read here too, so the person sees which course they picked.
function titleOf(text) {
  if (!/^\uFEFF?\s*Fractal \d+/.test(text)) return null;
  const m = text.match(/^\s*#Begin Course "((?:[^"\\]|\\.)*)"/m);
  return m ? m[1].replace(/\\(.)/g, "$1") : null;
}

async function choose(file) {
  chosenText = "";
  $("drop").classList.remove("chosen");
  showMessage($("uploadMsg"), "");
  if (!file) return;
  if (!/\.fractal$/i.test(file.name))
    return showMessage($("uploadMsg"), "Please choose a .fractal file exported from Fractal.", "error");
  if (file.size > 8 * 1024 * 1024)
    return showMessage($("uploadMsg"), "That file is larger than 8 MB.", "error");

  const text = await file.text();
  const title = titleOf(text);
  if (!title) return showMessage($("uploadMsg"), "This doesn't look like a Fractal course file.", "error");

  chosenText = text;
  $("drop").classList.add("chosen");
  $("dropMain").textContent = title;
  $("dropSub").textContent = `${file.name} · ${size(file.size)} · click to choose another file`;
}

async function upload(e) {
  e.preventDefault();
  const uploader = $("uploader").value.trim();
  if (!chosenText) return showMessage($("uploadMsg"), "Please choose a .fractal file first.", "error");
  if (!uploader) { $("uploader").focus(); return showMessage($("uploadMsg"), "Please enter your name.", "error"); }

  $("uploadBtn").disabled = true;
  showMessage($("uploadMsg"), "Uploading…");
  try {
    const res = await fetch("/api/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploader, content: chosenText }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "The upload failed. Please try again.");

    localStorage.setItem("fractalName", uploader);
    newId = data.id;
    courses.unshift(data);
    fillSubjects();
    render();
    resetDrop();
    showMessage($("uploadMsg"), `“${data.title}” is now shared. Students can download it below.`, "ok");
  } catch (err) {
    showMessage($("uploadMsg"), err.message, "error");
  } finally {
    $("uploadBtn").disabled = false;
  }
}

function resetDrop() {
  chosenText = "";
  $("file").value = "";
  $("drop").classList.remove("chosen");
  $("dropMain").innerHTML = "Drop a <b>.fractal</b> file here, or <u>choose one</u>";
  $("dropSub").textContent = "In Fractal, open the course and press Export.";
}

function showMessage(el, text, kind = "") {
  el.textContent = text;
  el.className = "message" + (kind ? " " + kind : "");
}

// ---- Wiring --------------------------------------------------------------------

$("file").addEventListener("change", e => choose(e.target.files[0]));
const drop = $("drop");
["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => choose(e.dataTransfer.files[0]));
$("uploadForm").addEventListener("submit", upload);
["search", "subject", "sort"].forEach(id => $(id).addEventListener("input", render));

$("uploader").value = localStorage.getItem("fractalName") || "";
if (APP_DOWNLOAD_URL) { $("getApp").href = APP_DOWNLOAD_URL; $("getApp").hidden = false; }
loadCourses();
