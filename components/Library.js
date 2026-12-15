"use client";
// The upload panel and the course list. Runs in the browser and talks to app/api.

import { useEffect, useMemo, useRef, useState } from "react";

const MAX_FILE_BYTES = 4 * 1024 * 1024;   // the same limit as lib/course.js

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const size = bytes => bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
function when(date) {
    const days = Math.floor((Date.now() - new Date(date)) / 86400000);
    if (days < 1) return "today";
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    return new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// The title is read here too, so the person sees which course they picked.
function titleOf(text) {
    if (!/^﻿?\s*Fractal \d+/.test(text)) return null;
    const m = text.match(/^\s*#Begin Course "((?:[^"\\]|\\.)*)"/m);
    return m ? m[1].replace(/\\(.)/g, "$1") : null;
}

export default function Library() {
    const [courses, setCourses] = useState(null);   // null while loading
    const [loadFailed, setLoadFailed] = useState(false);
    const [query, setQuery] = useState("");
    const [subject, setSubject] = useState("");
    const [sort, setSort] = useState("new");
    const [newId, setNewId] = useState("");

    useEffect(() => {
        fetch("/api/courses")
            .then(res => { if (!res.ok) throw new Error(); return res.json(); })
            .then(setCourses)
            .catch(() => setLoadFailed(true));
    }, []);

    const subjects = useMemo(() => [...new Set((courses || []).map(c => c.category).filter(Boolean))].sort(), [courses]);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = (courses || []).filter(c =>
            (!subject || c.category === subject) &&
            (!q || [c.title, c.category, c.uploader, c.description].join(" ").toLowerCase().includes(q)));
        if (sort === "popular") list.sort((a, b) => b.downloads - a.downloads);
        else if (sort === "name") list.sort((a, b) => a.title.localeCompare(b.title));
        else list.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
        return list;
    }, [courses, query, subject, sort]);

    function added(course) {
        setNewId(course.id);
        setCourses(list => [course, ...(list || [])]);
    }
    function downloaded(id) {
        setTimeout(() => setCourses(list => list.map(c => c.id === id ? { ...c, downloads: c.downloads + 1 } : c)), 300);
    }

    const listMessage =
        loadFailed ? "Could not load the courses. Please refresh the page." :
        courses === null ? "Loading courses…" :
        !courses.length ? "No courses yet. Be the first to upload one!" :
        !shown.length ? "No courses match your search." : "";

    return (
        <>
            <Upload onUploaded={added} />

            <section aria-labelledby="listTitle">
                <div className="list-head">
                    <h2 id="listTitle">Courses {courses?.length > 0 && <span className="count">({shown.length})</span>}</h2>
                    <div className="filters">
                        <input type="search" placeholder="Search courses or names" aria-label="Search courses"
                               value={query} onChange={e => setQuery(e.target.value)} />
                        <select aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)}>
                            <option value="">All subjects</option>
                            {subjects.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select aria-label="Sort by" value={sort} onChange={e => setSort(e.target.value)}>
                            <option value="new">Newest first</option>
                            <option value="popular">Most downloaded</option>
                            <option value="name">A to Z</option>
                        </select>
                    </div>
                </div>
                <p className={"message" + (loadFailed ? " error" : "")} role="status">{listMessage}</p>
                <div className="grid">
                    {shown.map(c => <CourseCard key={c.id} course={c} isNew={c.id === newId} onDownload={() => downloaded(c.id)} />)}
                </div>
            </section>
        </>
    );
}

function CourseCard({ course: c, isNew, onDownload }) {
    return (
        <article className={"course card" + (isNew ? " new" : "")}>
            <div className="tags">
                {c.category && <span className="tag subject">{c.category}</span>}
                {c.level && <span className="tag level">{c.level}</span>}
            </div>
            <h3 className="title">{c.title}</h3>
            <p className="desc">{c.description || "No description."}</p>
            <p className="stats">{[plural(c.modules, "module"), plural(c.decks, "deck"), plural(c.cards, "card"), size(c.size)].join(" · ")}</p>
            <div className="foot">
                <p className="by">Shared by <b>{c.uploader}</b> · {when(c.uploadedAt)} · {plural(c.downloads, "download")}</p>
                <a className="btn download" href={`/api/courses/${encodeURIComponent(c.id)}/download`}
                   aria-label={`Download ${c.title}`} onClick={onDownload}>Download</a>
            </div>
        </article>
    );
}

function Upload({ onUploaded }) {
    const [chosen, setChosen] = useState(null);   // { text, title, name, size }
    const [uploader, setUploader] = useState("");
    const [message, setMessage] = useState({ text: "", kind: "" });
    const [busy, setBusy] = useState(false);
    const [over, setOver] = useState(false);
    const fileInput = useRef(null);

    useEffect(() => { setUploader(localStorage.getItem("fractalName") || ""); }, []);

    const say = (text, kind = "") => setMessage({ text, kind });

    async function choose(file) {
        setChosen(null);
        say("");
        if (!file) return;
        if (!/\.fractal$/i.test(file.name)) return say("Please choose a .fractal file exported from Fractal.", "error");
        if (file.size > MAX_FILE_BYTES) return say("That file is larger than 4 MB.", "error");

        const text = await file.text();
        const title = titleOf(text);
        if (!title) return say("This doesn't look like a Fractal course file.", "error");
        setChosen({ text, title, name: file.name, size: file.size });
    }

    async function upload(e) {
        e.preventDefault();
        const name = uploader.trim();
        if (!chosen) return say("Please choose a .fractal file first.", "error");
        if (!name) return say("Please enter your name.", "error");

        setBusy(true);
        say("Uploading…");
        try {
            const res = await fetch("/api/courses", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ uploader: name, content: chosen.text }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "The upload failed. Please try again.");

            localStorage.setItem("fractalName", name);
            onUploaded(data);
            setChosen(null);
            if (fileInput.current) fileInput.current.value = "";
            say(`“${data.title}” is now shared. Students can download it below.`, "ok");
        } catch (err) {
            say(err.message, "error");
        } finally {
            setBusy(false);
        }
    }

    const dragOn = e => { e.preventDefault(); setOver(true); };
    const dragOff = e => { e.preventDefault(); setOver(false); };

    return (
        <section className="upload card" aria-labelledby="uploadTitle">
            <h2 id="uploadTitle">Upload a course</h2>
            <form onSubmit={upload} noValidate>
                <label className={"drop" + (over ? " over" : "") + (chosen ? " chosen" : "")}
                       onDragEnter={dragOn} onDragOver={dragOn} onDragLeave={dragOff}
                       onDrop={e => { dragOff(e); choose(e.dataTransfer.files[0]); }}>
                    <input ref={fileInput} type="file" accept=".fractal" className="visually-hidden"
                           onChange={e => choose(e.target.files[0])} />
                    {chosen ? (
                        <>
                            <span className="drop-main">{chosen.title}</span>
                            <span className="drop-sub">{chosen.name} · {size(chosen.size)} · click to choose another file</span>
                        </>
                    ) : (
                        <>
                            <span className="drop-main">Drop a <b>.fractal</b> file here, or <u>choose one</u></span>
                            <span className="drop-sub">In Fractal, open the course and press Export.</span>
                        </>
                    )}
                </label>
                <div className="row">
                    <label className="field">
                        <span>Your name</span>
                        <input type="text" maxLength={40} autoComplete="name" placeholder="Shown next to the course"
                               value={uploader} onChange={e => setUploader(e.target.value)} />
                    </label>
                    <button type="submit" className="btn primary" disabled={busy}>Upload course</button>
                </div>
                <p className={"message" + (message.kind ? " " + message.kind : "")} role="status">{message.text}</p>
            </form>
        </section>
    );
}
