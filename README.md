# Plex Anime Metadata Provider (AniDB + MyAnimeList)

A self-hostable [Plex Custom Metadata Provider](https://forums.plex.tv/t/announcement-custom-metadata-providers/934384)
that serves anime metadata to Plex Media Server by aggregating:

- **[AniDB](https://anidb.net)**, via its **official HTTP API** (never scraped — AniDB's
  [policy](https://anidb.net/policy) explicitly prohibits scraping the site) plus the
  public `anime-titles` dump AniDB itself publishes for title→id lookups.
- **[MyAnimeList](https://myanimelist.net)**, via **[Jikan](https://jikan.moe)**, an
  open-source, read-only wrapper around MAL's public data — used on-demand and cached
  aggressively rather than bulk-mirrored, to stay a good citizen of MAL's data.

This targets Plex's **new HTTP-based Custom Metadata Provider** system (PMS 1.43+), which
is replacing the legacy Python `.bundle` agent format (legacy agents are being phased out).
It implements the `metadata` and `match` Features for the `show`, `season`, `episode`, and
`movie` metadata types.

## Why not "scrape AniDB and MAL"?

AniDB's terms explicitly forbid scraping their database. MyAnimeList's own official API
requires per-user OAuth and isn't well-suited to a shared/public metadata service, and
Jikan (the common community alternative) itself warns against being used to bulk-populate
a personal database. So instead of scraping, this project:

- Talks to AniDB only through its documented HTTP API + the sanctioned titles dump,
  rate-limited to one request every `ANIDB_MIN_INTERVAL_MS` (default 2s, never lower).
- Talks to MAL only through Jikan, fetching a title only when a Plex client actually
  asks for it (never a bulk crawl), rate-limited under Jikan's published ceiling, and
  cached for `JIKAN_CACHE_TTL_HOURS` (default 24h) / `ANIDB_CACHE_TTL_HOURS` (default 72h)
  so repeated Plex scans don't re-hit either source.

**You must register your own AniDB HTTP API client** before this will return real AniDB
data — see [AniDB Client Registration](#anidb-client-registration) below. This is required
by AniDB for every application talking to their API; there's no way around it, and it's free.

## How anime numbering is handled

AniDB does not split a series into TVDB/TMDB-style seasons — every entry (including
sequels) is its own AniDB anime id, in AniDB's own episode numbering. This provider keeps
that native structure rather than remapping to absolute/TVDB-style seasons:

- `Season 1` = AniDB "regular" episodes (`epno` without a prefix), in AniDB's own order.
- `Season 0` ("Specials") = AniDB "special" episodes (`epno` like `S1`, `S2`, ...).
- A sequel/spin-off series is exposed as its own separate `show`, exactly as AniDB itself
  models it (this also matches how most existing anime file libraries are organized).

## Requirements

- Node.js 20+ (or Docker)
- A registered AniDB HTTP API client name (free, see below)
- Plex Media Server 1.43+ with Custom Metadata Providers enabled

## AniDB Client Registration

1. Log into (or create) an AniDB account.
2. Go to <https://anidb.net/perl-bin/animedb.pl?show=client> and register a new HTTP client.
   Pick a unique, lowercase client name — this identifies your deployment to AniDB.
3. Put that name in `.env` as `ANIDB_CLIENT_NAME`, and start `ANIDB_CLIENT_VERSION` at `1`.
4. **Bump `ANIDB_CLIENT_VERSION`** any time you change how requests are shaped/parsed —
   AniDB uses this to track compatibility, and it's part of their terms for API clients.

## Setup

```bash
cp .env.example .env
# edit .env: set ANIDB_CLIENT_NAME (see above), PROVIDER_IDENTIFIER, PROVIDER_TITLE

npm install
npm run build
npm start
# -> listening on http://localhost:8385
```

Or with Docker:

```bash
cp .env.example .env   # edit as above
docker compose up -d --build
```

## Unraid installation (easiest option)

A ready-to-use Docker image is built and published automatically to GitHub Container Registry
(`ghcr.io/thrathius/plex-anime-metadata-provider:latest`) on every update, along with a
Community Applications-compatible template.

**Option A — via Community Applications template repository:**

1. In Unraid, go to **Apps** (Community Applications) → click the gear icon (Settings) →
   **Template repositories**.
2. Add this URL and click **Save**:
   `https://github.com/Thrathius/plex-anime-metadata-provider`
3. Go back to **Apps**, search for `plex-anime-metadata-provider`, and click **Install**.
4. Fill in the two required fields the template asks for:
   - **ANIDB_CLIENT_NAME** — your own registered AniDB client name (see
     [AniDB Client Registration](#anidb-client-registration) above; there is no way around
     registering your own — it's free and takes ~2 minutes).
   - **PROVIDER_IDENTIFIER** — change `yourname` to something unique to you, e.g.
     `tv.plex.agents.custom.jsmith.anianime`.
5. Click **Apply**. The container starts listening on port `8385` (mapped to the same port
   on the host by default — change it in the template if it conflicts with something else).
6. Point Plex's Custom Metadata Provider setting at `http://<your-unraid-ip>:8385/` (see
   [Registering with Plex](#registering-with-plex) above).

**Option B — manual template import (no repo add needed):**

1. In Unraid, go to **Docker** → **Add Container**.
2. Click **Template** (top-right) → paste this URL into "Template URL to load config":
   `https://raw.githubusercontent.com/Thrathius/plex-anime-metadata-provider/main/unraid-templates/plex-anime-metadata-provider.xml`
3. Fill in `ANIDB_CLIENT_NAME` and `PROVIDER_IDENTIFIER` as in step 4 above, then **Apply**.

Persistent cache data (AniDB title index + cached AniDB/MAL records) is stored at
`/mnt/user/appdata/plex-anime-metadata-provider` by default — safe to back up or clear if
you ever want a fresh cache.

## Registering with Plex

Custom Metadata Providers are a beta feature of Plex Media Server 1.43+. Point your PMS at
this service's base URL (e.g. `http://your-host:8385/`) following Plex's current
instructions for adding a custom metadata provider — this UI/config path is still evolving
in Plex's beta, so check the [Custom Metadata Providers announcement thread](https://forums.plex.tv/t/announcement-custom-metadata-providers/934384)
for the latest steps if Plex's own docs haven't caught up yet.

Current beta limitations from Plex's side (not this project): only Movie and TV libraries
are supported, requests are unauthenticated, and there's no metadata-for-streams support yet.

## API surface implemented

| Method | Path                                   | Purpose                              |
|--------|-----------------------------------------|---------------------------------------|
| GET    | `/`                                      | MediaProvider descriptor              |
| POST   | `/library/metadata/matches`              | Resolve a title/guid hint to a match  |
| GET    | `/library/metadata/:ratingKey`           | Metadata for a show/season/episode/movie |
| GET    | `/library/metadata/:ratingKey/children`  | Seasons of a show, or episodes of a season (paginated) |
| GET    | `/library/metadata/:ratingKey/images`    | Image assets for an item              |

`ratingKey` format (opaque, provider-internal): `anidb-{aid}`, `anidb-{aid}-s{season}`,
`anidb-{aid}-s{season}-e{episode}`, `anidb-{aid}-movie`.

## Testing

```bash
npm test
```

Unit tests cover the AniDB+MAL merge/mapping logic and the full route surface (with the
upstream resolver mocked, so tests don't require AniDB credentials or network access).

To smoke-test against the real AniDB API once you have a registered client name:

```bash
curl -s -X POST http://localhost:8385/library/metadata/matches \
  -H 'Content-Type: application/json' \
  -d '{"title":"Cowboy Bebop","type":2}' | jq
```

## Configuration reference

See `.env.example` for the full list. Key knobs:

- `ANIDB_MIN_INTERVAL_MS` — minimum ms between AniDB HTTP API calls (default 2000; do not lower).
- `ANIDB_CACHE_TTL_HOURS` / `JIKAN_CACHE_TTL_HOURS` — how long fetched records are cached before re-fetching.
- `ANIDB_TITLES_REFRESH_HOURS` — how often the AniDB title dump (used for search) is re-downloaded.

## Scaling this beyond a single-user deployment

The default cache is a flat JSON file (zero native build dependencies, easy to run
anywhere). If you're running this for many concurrent Plex servers/users, swap
`src/services/cache.ts` for Redis or SQLite — the `Cache` interface it exposes
(`get`/`set`/`wrap`) is the only thing call sites depend on.

## License

MIT. Not affiliated with AniDB, MyAnimeList, or Plex.
