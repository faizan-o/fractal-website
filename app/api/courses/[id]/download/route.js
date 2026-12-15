// GET /api/courses/:id/download   sends the .fractal file and adds 1 to its download count

import { ObjectId } from "mongodb";
import { getCourses } from "../../../../../lib/db.js";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
    const { id } = await params;
    if (!ObjectId.isValid(id)) return new Response("Course not found.", { status: 404 });

    try {
        const courses = await getCourses();
        const course = await courses.findOneAndUpdate(
            { _id: new ObjectId(id) }, { $inc: { downloads: 1 } }, { projection: { title: 1, content: 1 } });
        if (!course) return new Response("Course not found.", { status: 404 });

        const name = (course.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "course") + ".fractal";
        return new Response(course.content, {
            headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Content-Disposition": `attachment; filename="${name}"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (err) {
        console.error(err);
        return new Response("Something went wrong on the server.", { status: 500 });
    }
}
