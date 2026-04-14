import {
  memo,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPosterDataUrl, generateCatalog } from "./data/catalog.js";

const CATALOG = generateCatalog(10000);
const NAV_ITEMS = [
  { id: "home", label: "Home" },
  { id: "tv", label: "TV Shows" },
  { id: "movie", label: "Movies" },
  { id: "video-game", label: "Video Games" },
  { id: "search", label: "Search" },
  { id: "profile", label: "Profile" },
];

const STORAGE_KEYS = {
  auth: "pulseflix-auth",
  watchlist: "pulseflix-watchlist",
  history: "pulseflix-history",
};

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function usePersistentState(key, fallback) {
  const [value, setValue] = useState(() => readStorage(key, fallback));

  useEffect(() => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}

function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);

  return debounced;
}

function useLazyWindow(items, step = 24) {
  const [visibleCount, setVisibleCount] = useState(step);
  const anchorRef = useRef(null);

  useEffect(() => {
    setVisibleCount(step);
  }, [items, step]);

  useEffect(() => {
    const node = anchorRef.current;
    if (!node) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          setVisibleCount((current) => Math.min(current + step, items.length));
        }
      },
      { rootMargin: "240px" }
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [items.length, step]);

  return {
    visibleItems: items.slice(0, visibleCount),
    hasMore: visibleCount < items.length,
    anchorRef,
  };
}

function useConnectivity() {
  const [state, setState] = useState({
    browserOnline: navigator.onLine,
    simulatedOnline: true,
    lastSync: new Date().toLocaleTimeString(),
  });

  useEffect(() => {
    const handleOnline = () => {
      setState((current) => ({
        ...current,
        browserOnline: true,
        lastSync: new Date().toLocaleTimeString(),
      }));
    };

    const handleOffline = () => {
      setState((current) => ({ ...current, browserOnline: false }));
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const shouldFlip = Math.random() < 0.28;
      if (!shouldFlip) {
        return;
      }

      setState((current) => {
        const nextOnline = !current.simulatedOnline;
        return {
          ...current,
          simulatedOnline: nextOnline,
          lastSync: nextOnline ? new Date().toLocaleTimeString() : current.lastSync,
        };
      });
    }, 15000);

    return () => window.clearInterval(interval);
  }, []);

  return {
    ...state,
    online: state.browserOnline && state.simulatedOnline,
  };
}

function getFeatured(items, online) {
  const featuredItems = items.filter((item) => item.featured);
  const bucket = Math.floor(Date.now() / 1000 / 60 / 20);
  const base = featuredItems[bucket % featuredItems.length] ?? items[0];
  return online ? base : items[(base.id + 13) % items.length];
}

function queryCatalog(items, query) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [];
  }

  return items.filter((item) => {
    return (
      item.title.toLowerCase().includes(normalized) ||
      String(item.id).includes(normalized) ||
      String(item.year).includes(normalized)
    );
  });
}

const PosterImage = memo(function PosterImage({ item, alt }) {
  const src = useMemo(() => createPosterDataUrl(item), [item]);
  return <img src={src} alt={alt} loading="lazy" />;
});

const MediaCard = memo(function MediaCard({
  item,
  onOpen,
  onToggleWatchlist,
  isSaved,
}) {
  return (
    <article className="media-card">
      <button className="media-card__poster" onClick={() => onOpen(item)} type="button">
        <PosterImage item={item} alt={item.title} />
      </button>
      <div className="media-card__content">
        <div>
          <p className="media-card__eyebrow">
            {item.kind.replace("-", " ")} · {item.year}
          </p>
          <h3>{item.title}</h3>
          <p className="media-card__meta">
            {item.genre} · {item.duration} · {item.matchScore}% match
          </p>
        </div>
        <div className="media-card__actions">
          <button onClick={() => onOpen(item)} type="button">
            Preview
          </button>
          <button onClick={() => onToggleWatchlist(item.id)} type="button">
            {isSaved ? "Saved" : "Watchlist"}
          </button>
        </div>
      </div>
    </article>
  );
});

function App() {
  const [auth, setAuth] = usePersistentState(STORAGE_KEYS.auth, null);
  const [watchlist, setWatchlist] = usePersistentState(STORAGE_KEYS.watchlist, []);
  const [history, setHistory] = usePersistentState(STORAGE_KEYS.history, []);
  const [view, setView] = useState("home");
  const [selected, setSelected] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const deferredQuery = useDeferredValue(searchInput);
  const debouncedQuery = useDebouncedValue(deferredQuery, 280);
  const connectivity = useConnectivity();

  const featured = useMemo(
    () => getFeatured(CATALOG, connectivity.online),
    [connectivity.online]
  );

  const filteredCatalog = useMemo(() => {
    if (view === "home") {
      return CATALOG;
    }
    if (view === "profile" || view === "search") {
      return [];
    }
    return CATALOG.filter((item) => item.kind === view);
  }, [view]);

  const heroRail = useMemo(() => CATALOG.slice(0, 12), []);
  const trendingRail = useMemo(() => CATALOG.slice(300, 318), []);
  const { visibleItems, hasMore, anchorRef } = useLazyWindow(filteredCatalog, 24);

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setSearchResults([]);
      setSearchLoading(false);
      return undefined;
    }

    let active = true;
    setSearchLoading(true);

    const timer = window.setTimeout(() => {
      const nextResults = queryCatalog(CATALOG, debouncedQuery).slice(0, 40);
      if (!active) {
        return;
      }

      startTransition(() => {
        setSearchResults(nextResults);
        setSearchLoading(false);
      });
    }, 320);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [debouncedQuery]);

  useEffect(() => {
    if (connectivity.online) {
      setSelected((current) => (current ? { ...current } : current));
    }
  }, [connectivity.online]);

  const savedLookup = useMemo(() => new Set(watchlist), [watchlist]);
  const historyItems = useMemo(
    () =>
      history
        .map((id) => CATALOG.find((item) => item.id === id))
        .filter(Boolean)
        .slice(0, 20),
    [history]
  );
  const watchlistItems = useMemo(
    () => watchlist.map((id) => CATALOG.find((item) => item.id === id)).filter(Boolean),
    [watchlist]
  );

  function handleOpenPreview(item) {
    setSelected(item);
    setHistory((current) => [item.id, ...current.filter((id) => id !== item.id)].slice(0, 40));
  }

  function handleToggleWatchlist(id) {
    setWatchlist((current) =>
      current.includes(id) ? current.filter((itemId) => itemId !== id) : [id, ...current]
    );
  }

  function handleAuthSubmit(formData) {
    const email = formData.get("email")?.toString().trim();
    const name = formData.get("name")?.toString().trim();
    setAuth({
      name: name || "Guest Viewer",
      email: email || "guest@pulseflix.local",
      guest: !email,
    });
  }

  function handleGuestLogin() {
    setAuth({
      name: "Guest Viewer",
      email: "guest@pulseflix.local",
      guest: true,
    });
  }

  function handleSignOut() {
    setAuth(null);
    setSelected(null);
    setView("home");
  }

  if (!auth) {
    return <AuthScreen onGuestLogin={handleGuestLogin} onSubmit={handleAuthSubmit} />;
  }

  return (
    <div className="app-shell">
      <div className="background-glow background-glow--one" />
      <div className="background-glow background-glow--two" />

      <header className="topbar">
        <div>
          <p className="brand-mark">PulseFlix Desk</p>
          <h1>Short-form streaming console</h1>
        </div>
        <div className="topbar__meta">
          <span className={`network-pill ${connectivity.online ? "online" : "offline"}`}>
            {connectivity.online ? "Online" : "Offline"} · synced {connectivity.lastSync}
          </span>
          <button className="ghost-btn" onClick={() => setView("profile")} type="button">
            {auth.name}
          </button>
        </div>
      </header>

      <nav className="nav-strip" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            onClick={() => setView(item.id)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className={`screen screen--${view}`}>
        {view === "home" && (
          <>
            <HeroSection
              featured={featured}
              isSaved={savedLookup.has(featured.id)}
              onOpen={handleOpenPreview}
              onToggleWatchlist={handleToggleWatchlist}
            />
            <Rail
              title="Today’s top show"
              items={[featured, ...heroRail.filter((item) => item.id !== featured.id).slice(0, 7)]}
              savedLookup={savedLookup}
              onOpen={handleOpenPreview}
              onToggleWatchlist={handleToggleWatchlist}
            />
            <Rail
              title="Trending tonight"
              items={trendingRail}
              savedLookup={savedLookup}
              onOpen={handleOpenPreview}
              onToggleWatchlist={handleToggleWatchlist}
            />
            <GallerySection
              title="Complete library"
              items={visibleItems}
              hasMore={hasMore}
              anchorRef={anchorRef}
              savedLookup={savedLookup}
              onOpen={handleOpenPreview}
              onToggleWatchlist={handleToggleWatchlist}
            />
          </>
        )}

        {(view === "tv" || view === "movie" || view === "video-game") && (
          <GallerySection
            title={`${NAV_ITEMS.find((item) => item.id === view)?.label ?? "Browse"} library`}
            subtitle={`Showing ${filteredCatalog.length.toLocaleString()} items with lazy rendering.`}
            items={visibleItems}
            hasMore={hasMore}
            anchorRef={anchorRef}
            savedLookup={savedLookup}
            onOpen={handleOpenPreview}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {view === "search" && (
          <SearchSection
            input={searchInput}
            loading={searchLoading}
            results={searchResults}
            onChange={setSearchInput}
            savedLookup={savedLookup}
            onOpen={handleOpenPreview}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {view === "profile" && (
          <ProfileSection
            auth={auth}
            historyItems={historyItems}
            watchlistItems={watchlistItems}
            savedLookup={savedLookup}
            onOpen={handleOpenPreview}
            onToggleWatchlist={handleToggleWatchlist}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {selected && (
        <PreviewModal
          item={selected}
          isSaved={savedLookup.has(selected.id)}
          onClose={() => setSelected(null)}
          onToggleWatchlist={handleToggleWatchlist}
        />
      )}
    </div>
  );
}

function AuthScreen({ onGuestLogin, onSubmit }) {
  return (
    <div className="auth-screen">
      <div className="auth-screen__panel">
        <p className="brand-mark">PulseFlix Desk</p>
        <h1>Open the storefront in one step.</h1>
        <p className="auth-screen__copy">
          Sign in as a user or enter as guest to explore the full 10,000-title catalog.
        </p>
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(new FormData(event.currentTarget));
          }}
        >
          <label>
            Name
            <input name="name" placeholder="Abhinav Gupta" type="text" />
          </label>
          <label>
            Email
            <input name="email" placeholder="you@example.com" type="email" />
          </label>
          <div className="auth-form__actions">
            <button type="submit">Sign in</button>
            <button className="ghost-btn" onClick={onGuestLogin} type="button">
              Continue as guest
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function HeroSection({ featured, isSaved, onOpen, onToggleWatchlist }) {
  return (
    <section className="hero">
      <div className="hero__copy">
        <p className="hero__eyebrow">Today’s top show</p>
        <h2>{featured.title}</h2>
        <p className="hero__meta">
          {featured.genre} · {featured.year} · {featured.duration}
        </p>
        <p className="hero__description">{featured.synopsis}</p>
        <div className="hero__actions">
          <button onClick={() => onOpen(featured)} type="button">
            Watch preview
          </button>
          <button className="ghost-btn" onClick={() => onToggleWatchlist(featured.id)} type="button">
            {isSaved ? "In watchlist" : "Add to watchlist"}
          </button>
        </div>
      </div>
      <div className="hero__art">
        <PosterImage item={featured} alt={featured.title} />
      </div>
    </section>
  );
}

function Rail({ title, items, savedLookup, onOpen, onToggleWatchlist }) {
  return (
    <section className="rail">
      <div className="section-heading">
        <h2>{title}</h2>
      </div>
      <div className="rail__track">
        {items.map((item) => (
          <MediaCard
            key={item.id}
            isSaved={savedLookup.has(item.id)}
            item={item}
            onOpen={onOpen}
            onToggleWatchlist={onToggleWatchlist}
          />
        ))}
      </div>
    </section>
  );
}

function GallerySection({
  title,
  subtitle,
  items,
  hasMore,
  anchorRef,
  savedLookup,
  onOpen,
  onToggleWatchlist,
}) {
  return (
    <section className="gallery-section">
      <div className="section-heading">
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : <p>Efficient lazy loading keeps rendering fast.</p>}
      </div>
      <div className="gallery-grid">
        {items.map((item) => (
          <MediaCard
            key={item.id}
            isSaved={savedLookup.has(item.id)}
            item={item}
            onOpen={onOpen}
            onToggleWatchlist={onToggleWatchlist}
          />
        ))}
      </div>
      <div className="load-anchor" ref={anchorRef}>
        {hasMore ? "Loading more titles…" : "You’ve reached the end of the catalog."}
      </div>
    </section>
  );
}

function SearchSection({
  input,
  loading,
  results,
  onChange,
  savedLookup,
  onOpen,
  onToggleWatchlist,
}) {
  return (
    <section className="search-section">
      <div className="section-heading">
        <h2>Search all content</h2>
        <p>Suggestions support title, ID, and release year with debounced querying.</p>
      </div>
      <label className="search-box">
        <span>Search by title, ID, or year</span>
        <input
          onChange={(event) => onChange(event.target.value)}
          placeholder="Try 2024, 88, Crimson, Protocol..."
          type="search"
          value={input}
        />
      </label>
      {loading ? <p className="search-status">Finding matches…</p> : null}
      {!loading && input && results.length === 0 ? (
        <p className="search-status">No matches yet. Try a different keyword.</p>
      ) : null}
      <div className="gallery-grid">
        {results.map((item) => (
          <MediaCard
            key={item.id}
            isSaved={savedLookup.has(item.id)}
            item={item}
            onOpen={onOpen}
            onToggleWatchlist={onToggleWatchlist}
          />
        ))}
      </div>
    </section>
  );
}

function ProfileSection({
  auth,
  historyItems,
  watchlistItems,
  savedLookup,
  onOpen,
  onToggleWatchlist,
  onSignOut,
}) {
  return (
    <section className="profile-section">
      <div className="profile-card">
        <p className="brand-mark">Viewer profile</p>
        <h2>{auth.name}</h2>
        <p>{auth.email}</p>
        <p>{auth.guest ? "Guest session" : "Signed-in session"}</p>
        <button onClick={onSignOut} type="button">
          Sign out
        </button>
      </div>
      <div className="profile-grid">
        <div>
          <div className="section-heading">
            <h2>Watchlist</h2>
            <p>{watchlistItems.length} saved titles</p>
          </div>
          <div className="gallery-grid gallery-grid--compact">
            {watchlistItems.map((item) => (
              <MediaCard
                key={item.id}
                isSaved={savedLookup.has(item.id)}
                item={item}
                onOpen={onOpen}
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </div>
        </div>
        <div>
          <div className="section-heading">
            <h2>Watch history</h2>
            <p>Recent previews you opened</p>
          </div>
          <div className="gallery-grid gallery-grid--compact">
            {historyItems.map((item) => (
              <MediaCard
                key={item.id}
                isSaved={savedLookup.has(item.id)}
                item={item}
                onOpen={onOpen}
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function PreviewModal({ item, isSaved, onClose, onToggleWatchlist }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-modal="true"
        className="preview-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="preview-modal__art">
          <PosterImage item={item} alt={item.title} />
        </div>
        <div className="preview-modal__copy">
          <p className="hero__eyebrow">Preview</p>
          <h2>{item.title}</h2>
          <p className="hero__meta">
            {item.kind.replace("-", " ")} · {item.year} · {item.duration}
          </p>
          <p className="hero__description">{item.synopsis}</p>
          <div className="hero__actions">
            <button onClick={() => onToggleWatchlist(item.id)} type="button">
              {isSaved ? "Remove from watchlist" : "Save to watchlist"}
            </button>
            <button className="ghost-btn" onClick={onClose} type="button">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
