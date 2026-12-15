// The connection to MongoDB. Only server code (the files in app/api) imports this,
// so the connection string never reaches the browser.

import { MongoClient } from "mongodb";

// On Vercel one server instance answers many requests, so the connection is made once
// and kept on globalThis. In development this also survives hot reloads.
export function getCourses() {
    if (!globalThis.fractalCourses) {
        const uri = process.env.MONGODB_URI;
        if (!uri) throw new Error("MONGODB_URI is not set. Add it to .env (local) or to the Vercel project's environment variables.");

        globalThis.fractalCourses = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 })
            .connect()
            .then(async client => {
                const courses = client.db(process.env.DB_NAME || "fractal").collection("courses");
                await courses.createIndex({ uploadedAt: -1 });
                await courses.createIndex({ uploaderKey: 1, uploadedAt: -1 });
                return courses;
            })
            .catch(err => {
                globalThis.fractalCourses = undefined;   // try again on the next request
                throw err;
            });
    }
    return globalThis.fractalCourses;
}
