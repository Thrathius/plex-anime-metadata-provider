// TypeScript shapes for the Plex Metadata object family, as documented at
// https://developer.plex.tv (Metadata Providers). Only the subset this
// provider emits is modeled; unused optional arrays are omitted rather than
// exhaustively typed.

export interface PlexImage {
  type: 'background' | 'backgroundSquare' | 'clearLogo' | 'coverPoster' | 'snapshot';
  url: string;
  alt?: string;
}

export interface PlexTag {
  tag: string;
  originalTag?: string;
}

export interface PlexPerson {
  tag: string;
  thumb?: string;
  role?: string;
  order?: number;
}

export interface PlexGuid {
  id: string;
}

export interface PlexRating {
  image: string;
  type: 'audience' | 'critic';
  value: number;
}

export interface PlexChildren {
  size: number;
  Metadata: PlexMetadata[];
}

export interface PlexMetadata {
  ratingKey: string;
  key: string;
  guid: string;
  type: 'movie' | 'show' | 'season' | 'episode';
  title: string;
  originallyAvailableAt?: string;
  thumb?: string;
  art?: string;
  contentRating?: string;
  originalTitle?: string;
  year?: number;
  summary?: string;
  isAdult?: boolean;
  duration?: number;

  // movie/show only
  tagline?: string;
  studio?: string;

  // season/episode
  parentRatingKey?: string;
  parentKey?: string;
  parentGuid?: string;
  parentType?: string;
  parentTitle?: string;
  parentThumb?: string;
  index?: number;

  // episode only
  grandparentRatingKey?: string;
  grandparentKey?: string;
  grandparentGuid?: string;
  grandparentType?: string;
  grandparentTitle?: string;
  grandparentThumb?: string;
  parentIndex?: number;

  Image?: PlexImage[];
  Genre?: PlexTag[];
  Guid?: PlexGuid[];
  Role?: PlexPerson[];
  Director?: PlexPerson[];
  Producer?: PlexPerson[];
  Writer?: PlexPerson[];
  Studio?: PlexTag[];
  Rating?: PlexRating[];
  Children?: PlexChildren;
}

export interface PlexMediaContainer {
  MediaContainer: {
    offset: number;
    totalSize: number;
    size: number;
    identifier: string;
    Metadata?: PlexMetadata[];
    Image?: PlexImage[];
  };
}
