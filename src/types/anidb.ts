export interface AnidbEpisode {
  epid: number;
  epno: string; // e.g. "1", "S1" for special
  type: number; // 1 = regular, 2 = special, 3 = credits, 4 = trailer, 5 = parody, 6 = other
  length?: number; // minutes
  airdate?: string;
  titles: { lang: string; title: string }[];
  summary?: string;
}

export interface AnidbCreator {
  name: string;
  type: string; // AniDB creator role, e.g. "Animation Work", "Direction", "Music", ...
}

export interface AnidbAnime {
  aid: number;
  type?: string; // TV Series, Movie, OVA, etc.
  episodeCount?: number;
  startDate?: string;
  endDate?: string;
  titles: { type: string; lang: string; title: string }[];
  mainTitle: string;
  description?: string;
  picture?: string; // filename, needs image server base URL
  ratings?: { permanent?: number; temporary?: number };
  genres: string[];
  characters?: { name: string; picture?: string; seiyuu?: string; seiyuuPicture?: string }[];
  creators: AnidbCreator[];
  resources?: { type: string; id: string }[]; // includes MAL id mapping when present
  episodes: AnidbEpisode[];
}
