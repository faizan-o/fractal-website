// GET  /api/courses       every course, newest first (?q= searches)
// POST /api/courses       upload: { "uploader": "Name", "content": "<the file's text>" }

import { createHash } from "node:crypto";
import { getCourses } from "../../../lib/db.js";
import { MAX_FILE_BYTES, UPLOADS_PER_HOUR, readCourse, hiddenFields, publicCourse } from "../../../lib/course.js";

export const dynamic = "force-dynamic";

const fail = (status, error) => Response.json({ error }, { status });

export async function GET(request) {
    try {
        const courses = await getCourses();
        const filter = {};
        const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
        if (q) {
            const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            filter.$or = [{ title: re }, { category: re }, { uploader: re }, { description: re }];
        }
        const list = await courses.find(filter, { projection: hiddenFields })
            .sort({ uploadedAt: -1 }).limit(500).toArray();
        return Response.json(list.map(publicCourse));
    } catch (err) {
        console.error(err);
        return fail(500, "Could not reach the database.");
    }
}

export async function POST(request) {
    try {
        const raw = await request.text();
        if (Buffer.byteLength(raw) > MAX_FILE_BYTES * 1.1) return fail(413, "The file is larger than 4 MB.");

        let body;
        try { body = JSON.parse(raw); } catch { return fail(400, "The upload could not be read."); }
        const uploader = String(body?.uploader || "").trim().slice(0, 40);
        const content = String(body?.content || "");
        if (!uploader) return fail(400, "Please enter your name.");
        if (!content) return fail(400, "Please choose a .fractal file.");
        const size = Buffer.byteLength(content);
        if (size > MAX_FILE_BYTES) return fail(413, "The file is larger than 4 MB.");

        const course = readCourse(content);
        if (course.error) return fail(400, course.error);

        // Limit uploads per visitor. The address is stored only as a hash, and kept in the
        // database because on Vercel each request can run on a different server.
        const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
        const uploaderKey = createHash("sha256").update("fractal-library:" + ip).digest("hex");
        const courses = await getCourses();
        const lastHour = await courses.countDocuments({ uploaderKey, uploadedAt: { $gt: new Date(Date.now() - 3600_000) } });
        if (lastHour >= UPLOADS_PER_HOUR) return fail(429, "Too many uploads from you this hour. Please try again later.");

        const doc = { ...course, uploader, uploadedAt: new Date(), size, downloads: 0, content, uploaderKey };
        const { insertedId } = await courses.insertOne(doc);
        return Response.json(publicCourse({ ...doc, _id: insertedId }), { status: 201 });
    } catch (err) {
        console.error(err);
        return fail(500, "Something went wrong on the server.");
    }
}
