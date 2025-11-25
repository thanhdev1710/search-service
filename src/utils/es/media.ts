export interface MediaItem {
  id?: string;
  mediaUrl: string;
  mediaType: string; // ví dụ: "image/jpeg", "video/mp4", "application/pdf"
}

export interface SearchPostItem {
  id: string;

  title?: string;
  content?: string;
  hashtags: string[];

  author_id: string;
  author_username?: string;
  author_fullname?: string;
  author_avatar?: string;

  like_count: number;
  comment_count: number;
  share_count: number;

  created_at?: string;
  updated_at?: string;
  visibility?: string;

  images: MediaItem[];
  videos: MediaItem[];
  files: MediaItem[];

  isLiked: boolean;
  isShared: boolean;

  score?: number;
  highlight?: Record<string, string[]>;
}

/**
 * Build filter media (IMAGE / VIDEO / FILE / ...)
 * Dùng trong search/hot/hashtag.
 */
export function buildMediaFilter(options?: {
  hasMedia?: boolean;
  mediaType?: string;
  mediaTypes?: string[];
}) {
  if (!options) return undefined;

  const { hasMedia, mediaType, mediaTypes } = options;

  const types =
    (mediaTypes && mediaTypes.length && mediaTypes) ||
    (mediaType ? [mediaType] : []);

  if (hasMedia && !types.length) {
    // Chỉ cần có media bất kỳ
    return {
      nested: {
        path: "media",
        query: {
          exists: { field: "media.mediaUrl" },
        },
      },
    };
  }

  if (types.length) {
    // Lọc theo loại media cụ thể
    return {
      nested: {
        path: "media",
        query: {
          bool: {
            must: [
              {
                terms: {
                  "media.mediaType": types,
                },
              },
            ],
          },
        },
      },
    };
  }

  return undefined;
}

/**
 * Tách media thành images / videos / files cho FE xài thẳng
 */
function splitMedia(rawMedia: any[] = []): {
  images: MediaItem[];
  videos: MediaItem[];
  files: MediaItem[];
} {
  const images: MediaItem[] = [];
  const videos: MediaItem[] = [];
  const files: MediaItem[] = [];

  for (const m of rawMedia) {
    if (!m) continue;

    const mediaType: string = m.mediaType || m.type || "";
    const mediaUrl: string = m.mediaUrl || m.url || "";

    if (!mediaUrl) continue;

    const item: MediaItem = {
      id: m.id,
      mediaUrl,
      mediaType,
    };

    if (mediaType.startsWith("image")) {
      images.push(item);
    } else if (mediaType.startsWith("video")) {
      videos.push(item);
    } else {
      files.push(item);
    }
  }

  return { images, videos, files };
}

/**
 * Map ES hit -> SearchPostItem
 * Thêm isLiked / isShared dựa trên viewerId
 *
 * Yêu cầu trong index có:
 *  - liked_by: string[] (hoặc likedBy)
 *  - shared_by: string[] (hoặc sharedBy)
 */
export function mapPostHit(hit: any, viewerId?: string): SearchPostItem {
  const src = hit._source || {};

  const { images, videos, files } = splitMedia(
    Array.isArray(src.media) ? src.media : []
  );

  const likedBy: string[] = Array.isArray(src.liked_by)
    ? src.liked_by
    : Array.isArray(src.likedBy)
    ? src.likedBy
    : [];

  const sharedBy: string[] = Array.isArray(src.shared_by)
    ? src.shared_by
    : Array.isArray(src.sharedBy)
    ? src.sharedBy
    : [];

  const isLiked =
    !!viewerId && Array.isArray(likedBy) && likedBy.includes(viewerId);
  const isShared =
    !!viewerId && Array.isArray(sharedBy) && sharedBy.includes(viewerId);

  return {
    id: src.id || hit._id,

    title: src.title || "",
    content: src.content || "",
    hashtags: Array.isArray(src.hashtags) ? src.hashtags : [],

    author_id: src.author_id,
    author_username: src.author_username,
    author_fullname: src.author_fullname,
    author_avatar: src.author_avatar, // ✅ thêm dòng này

    like_count: src.like_count ?? 0,
    comment_count: src.comment_count ?? 0,
    share_count: src.share_count ?? 0,

    created_at: src.created_at,
    updated_at: src.updated_at,
    visibility: src.visibility,

    images,
    videos,
    files,

    isLiked,
    isShared,

    score: hit._score,
    highlight: hit.highlight || {},
  };
}
