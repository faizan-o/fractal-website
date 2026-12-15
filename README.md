# Fractal Library

A small website where teachers upload Fractal courses (`.fractal` files) and students download them.

- **Upload:** pick or drop a `.fractal` file, type your name, press Upload. The page reads the course's title, subject, level and size from the file itself.
- **Download:** search or filter by subject, then press Download. Open the file in Fractal with **Import course**.

## How it works

```
Browser (public/)  ──HTTP──>  server.js (Node + Express)  ──>  MongoDB
```

The browser never talks to MongoDB itself, because that would expose the database password to every visitor. `server.js` serves the page and is the only part that knows the password.

| Address | What it does |
|---|---|
| `GET /api/courses` | Lists every course (without the file contents) |
| `POST /api/courses` | Uploads a course: `{ "uploader": "Name", "content": "<the file's text>" }` |
| `GET /api/courses/:id/download` | Downloads the file and adds 1 to its download count |

Limits: 8 MB per file, 20 uploads per visitor per hour.

## 1. Create the database (MongoDB Atlas, free)

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
2. **Database Access:** add a database user with a password.
3. **Network Access:** add `0.0.0.0/0` so your host can reach it.
4. **Connect › Drivers:** copy the connection string and put your password in it.

## 2. Run it on your own computer

```powershell
cd website
npm install
copy .env.example .env      # then paste your connection string into .env
npm run dev
```

Open <http://localhost:3000>.

## 3. Put it online (Render, free)

1. Push the repository to GitHub.
2. On [render.com](https://render.com) choose **New › Web Service** and pick the repository.
3. Settings: **Root directory** `website`, **Build command** `npm install`, **Start command** `npm start`.
4. Under **Environment**, add `MONGODB_URI` with your connection string.

On the free plan the site sleeps after about 15 minutes without visitors, so the first visit after that can take up to a minute.

## Settings

- To show a **Get Fractal for Windows** button, put your installer's link in `APP_DOWNLOAD_URL` at the top of `public/app.js`.
- To delete a course, remove its document from the `courses` collection in Atlas (**Browse Collections**). The site has no delete button, because anyone can upload.
