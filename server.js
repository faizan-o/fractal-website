// Fractal Library: a small server that stores shared .fractal courses in MongoDB
// and serves the website in public/.

import express from "express";
import { MongoClient, ObjectId } from "mongodb";

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "fractal";
const MAX_FILE_BYTES = 8 * 1024 * 1024;   // course files with pictures inside can be a few MB
const UPLOADS_PER_HOUR = 20;              // per visitor

if (!MONGODB_URI) {
    console.error("MONGODB_URI is not set. Copy .env.example to .env and fill it in.");
    process.exit(1);
}

const client = new MongoClient(MONGODB_URI);
await client.connect();
const courses = client.db(DB_NAME).collection("courses");
await courses.createIndex({ uploadedAt: -1 });

// ---- Reading a .fractal file ------------------------------------------------

// Pulls the course details out of the file's header, the same fields the app writes.
function readCourse(text) {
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

// ---- A simple limit on uploads per visitor ----------------------------------------

const recent = new Map();   // ip -> times of uploads in the last hour
function tooMany(ip) {
    const now = Date.now();
    const times = (recent.get(ip) || []).filter(t => now - t < 3600_000);
    recent.set(ip, times);
    if (times.length >= UPLOADS_PER_HOUR) return true;
    times.push(now);
    return false;
}

// ---- Routes ------------------------------------------------------------------

const app = express();
app.set("trust proxy", 1);   // behind Render's or Railway's proxy, so req.ip is the visitor's
app.use(express.static("public"));

const listFields = { content: 0 };
const publicCourse = c => ({ ...c, id: c._id.toString(), _id: undefined });

// Every course, newest first. ?q= searches the title, subject and uploader.
app.get("/api/courses", async (req, res) => {
    const filter = {};
    const q = String(req.query.q || "").trim().slice(0, 80);
    if (q) {
        const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$or = [{ title: re }, { category: re }, { uploader: re }, { description: re }];
    }
    const list = await courses.find(filter, { projection: listFields })
        .sort({ uploadedAt: -1 }).limit(500).toArray();
    res.json(list.map(publicCourse));
});

app.post("/api/courses", express.json({ limit: MAX_FILE_BYTES * 1.1 }), async (req, res) => {
    const uploader = String(req.body?.uploader || "").trim().slice(0, 40);
    const content = String(req.body?.content || "");
    if (!uploader) return res.status(400).json({ error: "Please enter your name." });
    if (!content) return res.status(400).json({ error: "Please choose a .fractal file." });
    if (Buffer.byteLength(content) > MAX_FILE_BYTES)
        return res.status(413).json({ error: "The file is larger than 8 MB." });
    if (tooMany(req.ip))
        return res.status(429).json({ error: "Too many uploads from you this hour. Please try again later." });

    const course = readCourse(content);
    if (course.error) return res.status(400).json({ error: course.error });

    const doc = { ...course, uploader, uploadedAt: new Date(), size: Buffer.byteLength(content), downloads: 0, content };
    const { insertedId } = await courses.insertOne(doc);
    delete doc.content;
    res.status(201).json(publicCourse({ ...doc, _id: insertedId }));
});

app.get("/api/courses/:id/download", async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(404).send("Course not found.");
    const course = await courses.findOneAndUpdate(
        { _id: new ObjectId(req.params.id) }, { $inc: { downloads: 1 } }, { projection: { title: 1, content: 1 } });
    if (!course) return res.status(404).send("Course not found.");

    const name = (course.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "course") + ".fractal";
    res.attachment(name).type("text/plain; charset=utf-8").send(course.content);
});

app.use((err, req, res, next) => {
    if (err.type === "entity.too.large") return res.status(413).json({ error: "The file is larger than 8 MB." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => console.log(`Fractal Library is running on http://localhost:${PORT}`));
