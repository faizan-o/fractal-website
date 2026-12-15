import Library from "../components/Library.js";

// Link to the installer, e.g. your GitHub release. Set it in the environment
// variable NEXT_PUBLIC_APP_DOWNLOAD_URL, or leave it empty to hide the button.
const APP_DOWNLOAD_URL = process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL || "";

export default function Home() {
    return (
        <>
            <header className="top">
                <a className="brand" href="/">
                    <img src="/logo.svg" alt="" width="36" height="36" />
                    <span>Fractal Library</span>
                </a>
                {APP_DOWNLOAD_URL && <a className="get-app" href={APP_DOWNLOAD_URL}>Get Fractal for Windows</a>}
            </header>

            <main>
                <section className="hero">
                    <h1>Share courses between teachers and students</h1>
                    <p>Teachers upload a course they exported from Fractal. Students download it and open it with <b>Import course</b> in the app.</p>
                </section>
                <Library />
            </main>

            <footer>Made for the Fundamentals of Computer Programming project, NUST · Files are shared publicly, so don&apos;t upload anything private.</footer>
        </>
    );
}
