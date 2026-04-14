const ADJECTIVES = [
  "Crimson",
  "Electric",
  "Shadow",
  "Silent",
  "Cosmic",
  "Velvet",
  "Golden",
  "Neon",
  "Feral",
  "Midnight",
  "Solar",
  "Echo",
];

const NOUNS = [
  "Signal",
  "Orbit",
  "District",
  "Archive",
  "Mirage",
  "Frontier",
  "Raiders",
  "Dynasty",
  "Voltage",
  "Rebellion",
  "Protocol",
  "Voyage",
];

const GENRES = [
  "Drama",
  "Sci-Fi",
  "Action",
  "Comedy",
  "Thriller",
  "Adventure",
  "Fantasy",
  "Mystery",
];

const KINDS = ["tv", "movie", "video-game"];

function buildTitle(index) {
  return `${ADJECTIVES[index % ADJECTIVES.length]} ${
    NOUNS[Math.floor(index / ADJECTIVES.length) % NOUNS.length]
  } ${index + 1}`;
}

export function createPosterDataUrl(item) {
  const hue = item.hue;
  const title = item.title.replace(/&/g, "&amp;");
  const genre = item.genre.replace(/&/g, "&amp;");
  const label = item.kind === "video-game" ? "VIDEO GAME" : item.kind.toUpperCase();
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 720">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="hsl(${hue} 82% 60%)" />
          <stop offset="100%" stop-color="hsl(${(hue + 70) % 360} 78% 24%)" />
        </linearGradient>
      </defs>
      <rect width="480" height="720" rx="32" fill="url(#g)" />
      <circle cx="390" cy="115" r="90" fill="rgba(255,255,255,0.16)" />
      <circle cx="120" cy="620" r="150" fill="rgba(255,255,255,0.1)" />
      <text x="40" y="74" fill="white" font-size="24" font-family="Avenir Next, Segoe UI, sans-serif" opacity="0.8">${label}</text>
      <text x="40" y="520" fill="white" font-size="48" font-weight="700" font-family="Avenir Next, Segoe UI, sans-serif">${title}</text>
      <text x="40" y="565" fill="white" font-size="28" font-family="Avenir Next, Segoe UI, sans-serif" opacity="0.86">${genre}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function generateCatalog(size = 10000) {
  const items = [];

  for (let index = 0; index < size; index += 1) {
    const kind = KINDS[index % KINDS.length];
    const genre = GENRES[index % GENRES.length];
    const year = 1985 + (index % 40);
    const seasons = kind === "tv" ? `${1 + (index % 8)} seasons` : null;
    const duration =
      kind === "movie"
        ? `${88 + (index % 52)} min`
        : kind === "video-game"
          ? `${12 + (index % 26)} hrs`
          : seasons;

    items.push({
      id: index + 1,
      title: buildTitle(index),
      kind,
      genre,
      year,
      hue: (index * 29) % 360,
      matchScore: 80 + (index % 20),
      duration,
      featured: index % 97 === 0,
      synopsis: `A ${genre.toLowerCase()} ${kind.replace("-", " ")} about momentum, pressure, and an impossible comeback that keeps escalating with every episode.`,
    });
  }

  return items;
}
