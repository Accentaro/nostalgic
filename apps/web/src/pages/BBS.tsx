import { FormEvent, useEffect, useState } from "react";

type Entry = {
  id: string;
  author: string;
  message: string;
  website: string | null;
  created_at: string;
};

type GuestbookData = {
  entries: Entry[];
  page: number;
  total: number;
  totalPages: number;
  canPost: boolean;
};

const API = "/guestbook/api/bbs";

function formatDate(value: string) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function BBSPage() {
  const [data, setData] = useState<GuestbookData | null>(null);
  const [page, setPage] = useState(1);
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);

  const loadEntries = async (targetPage = page) => {
    setLoading(true);
    try {
      const response = await fetch(`${API}?page=${targetPage}`);
      const payload = await response.json();
      if (!response.ok || !payload.success)
        throw new Error(payload.error || "Could not load the guestbook.");
      setData(payload.data);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load the guestbook.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEntries(page);
  }, [page]);

  const postEntry = async (event: FormEvent) => {
    event.preventDefault();
    if (posting) return;

    setPosting(true);
    setNotice("");
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ author: name, website, message }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success)
        throw new Error(payload.error || "Your message could not be posted.");

      setName("");
      setWebsite("");
      setMessage("");
      setNotice("Thanks for signing the guestbook.");
      setPage(1);
      await loadEntries(1);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your message could not be posted.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <main className="guestbook-page">
      <section className="guestbook-shell" aria-labelledby="guestbook-title">
        <a className="guestbook-back" href="/">
          « back to benjii.home
        </a>
        <header className="guestbook-header">
          <p>benjii&rsquo;s world</p>
          <h1 id="guestbook-title">the guestbook.</h1>
        </header>
        <p className="guestbook-intro">
          Thanks for visiting. Leave a little note, a link to your own corner of the web, or just
          say hello.
        </p>

        <form className="guestbook-form" onSubmit={postEntry}>
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              placeholder="Anonymous"
            />
          </label>
          <label>
            Website <span>(optional)</span>
            <input
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              inputMode="url"
              placeholder="https://your-site.example"
            />
          </label>
          <label>
            Message
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={600}
              required
              placeholder="Say something nice..."
              rows={6}
            />
          </label>
          <p className="guestbook-rule">One entry per visitor, please.</p>
          <button type="submit" disabled={posting || data?.canPost === false}>
            {posting ? "Sending..." : data?.canPost === false ? "Guestbook signed" : "Send"}
          </button>
        </form>

        {notice && (
          <p className="guestbook-notice" role="status">
            {notice}
          </p>
        )}

        <section className="guestbook-entries" aria-live="polite">
          <h2>
            Messages <span>({data?.total ?? 0})</span>
          </h2>
          {loading ? (
            <p className="guestbook-empty">Loading messages...</p>
          ) : data?.entries.length ? (
            data.entries.map((entry) => (
              <article className="guestbook-entry" key={entry.id}>
                <header>
                  <strong>{entry.author}</strong>
                  <time dateTime={entry.created_at}>{formatDate(entry.created_at)}</time>
                </header>
                {entry.website && (
                  <a href={entry.website} target="_blank" rel="noreferrer">
                    {entry.website}
                  </a>
                )}
                <p>{entry.message}</p>
              </article>
            ))
          ) : (
            <p className="guestbook-empty">No messages yet. Be the first to leave one.</p>
          )}

          {!!data && data.totalPages > 1 && (
            <nav className="guestbook-pagination" aria-label="Guestbook pages">
              <button type="button" onClick={() => setPage(page - 1)} disabled={page === 1}>
                ← newer
              </button>
              <span>
                page {page} of {data.totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(page + 1)}
                disabled={page === data.totalPages}
              >
                older →
              </button>
            </nav>
          )}
        </section>
      </section>
    </main>
  );
}
