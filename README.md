# Fractal Library

A website where teachers upload Fractal courses (`.fractal` files) and students download them. Built with Next.js and MongoDB, made to be hosted for free on Vercel.

- **Upload:** pick or drop a `.fractal` file, type your name, press Upload. The site reads the course's title, subject, level and size from the file itself.
- **Download:** search or filter by subject, then press Download. Open the file in Fractal with **Import course**.

## How it works

```
Browser  ──>  Next.js on Vercel  ──>  MongoDB Atlas
              app/page.js            (the courses collection)
              app/api/...
```

| File | What it does |
|---|---|
| `app/page.js`, `components/Library.js` | The page: the upload panel and the course list |
| `app/api/courses/route.js` | `GET` lists every course, `POST` uploads one |
| `app/api/courses/[id]/download/route.js` | Sends the file and adds 1 to its download count |
| `lib/db.js` | The connection to MongoDB. Only server code uses it, so the password never reaches the browser. |
| `lib/course.js` | Reads a course's details from its file, and the limits |

Limits: 4 MB per file (Vercel refuses larger uploads), 20 uploads per visitor per hour.

## 1. Create the database (MongoDB Atlas, free, no card)

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
2. **Database Access:** add a database user. Give it a password of only letters and numbers, because symbols like `@ # / :` break the connection string.
3. **Network Access:** add `0.0.0.0/0` (allow access from anywhere) and wait until it shows **Active**. Vercel has no fixed address, so this is needed.
4. **Connect › Drivers:** copy the connection string and put your password in it, without the `< >`.

## 2. Run it on your own computer

```powershell
npm install
copy .env.example .env      # then paste your connection string into .env
npm run dev
```

Open <http://localhost:3000>.

## 3. Put it online (Vercel, free, no card)

1. Push this repository to GitHub.
2. Sign in at [vercel.com](https://vercel.com) with GitHub and choose **Add New › Project**, then import the repository. Vercel recognises Next.js by itself.
3. Under **Environment Variables**, add `MONGODB_URI` (your connection string) and `DB_NAME` = `fractal`.
4. Press **Deploy**. You get an address like `fractal-library.vercel.app`. Every push to GitHub updates the site.

If the page says it could not load the courses, open the project in Vercel › **Logs**: the database error is there (usually Network Access or a wrong password).

## Settings

- To show a **Get Fractal for Windows** button, set `NEXT_PUBLIC_APP_DOWNLOAD_URL` to your installer's link (in `.env` and in Vercel), then redeploy.
- To delete a course, remove its document from the `courses` collection in Atlas (**Browse Collections**). The site has no delete button, because anyone can upload.
