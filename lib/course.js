// Rules shared by the API routes: limits, reading a .fractal file, and what a visitor may see.

// Vercel refuses request bodies over 4.5 MB, so files are kept under 4 MB.
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const UPLOADS_PER_HOUR = 20;   // per visitor

// Pulls the course details out of the file's header, the same fields the app writes.
export function readCourse(text) {
    const lines = text.replace(/^﻿/, "").split(/\r?\n/);
    const first = lines.find(l => l.trim() !== "");
    if (!first || !/^Fractal \d+\s*$/.test(first.trim()))
        return { error: "This is not a Fractal course file. It should start with “Fractal 1”." };

    const begin = text.match(/^\s*#Begin Course "((?:[^"\\]|\\.)*)"/m);
    if (!begin)
        return { error: "The file has no course in it." };

    // Settings of the course itself: the lines between #Begin Course and the first module.
    const start = text.indexOf(begin[0]) + begin[0].length;
    const nextBlock = text.slice(start).search(/^\s*#(Begin|RegisterAsset)/m);
    const header = nextBlock < 0 ? text.slice(start) : text.slice(start, start + nextBlock);
    const fields = {};
    for (const line of header.split(/\r?\n/)) {
        const m = line.match(/^\s*([a-z_]+)\s*=\s*(.*)$/);
        if (m) fields[m[1]] = m[2].trim();
    }
    const count = word => (text.match(new RegExp(`^\\s*#Begin ${word} `, "gm")) || []).length;
    const clip = (s, n) => (s || "").slice(0, n);

    return {
        title: clip(begin[1].replace(/\\(.)/g, "$1"), 120) || "Untitled course",
        category: clip(fields.category, 60),
        level: clip(fields.level, 40),
        author: clip(fields.author, 60),
        description: clip(fields.description, 400),
        courseId: clip(fields.course_id, 64),
        modules: count("Module"),
        decks: count("Deck"),
        cards: count("Card"),
    };
}

// Fields never sent to visitors: the file itself (only on download) and the uploader key.
export const hiddenFields = { content: 0, uploaderKey: 0 };

export function publicCourse({ _id, content, uploaderKey, ...rest }) {
    return { ...rest, id: _id.toString() };
}
