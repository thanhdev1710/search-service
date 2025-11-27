// services/postSearch.service.ts

import { esClient } from "../esClient";
import { POSTS_INDEX } from "../indices";
import {
  buildEngagementScript,
  buildFacebookScoreScript,
} from "../utils/es/score";
import { buildVisibilityFilter } from "../utils/es/visibility";
import { buildMediaFilter, mapPostHit } from "../utils/es/media";

// ===================== SEARCH POSTS =====================
export async function searchPosts(options: {
  q?: string;
  following?: string[];
  friendIds?: string[];
  viewerId?: string;
  isAdmin?: boolean;

  hasMedia?: boolean;
  mediaType?: string;
  mediaTypes?: string[];

  start?: number; // offset
  limit?: number; // page size
  size?: number; // backward compatible
}) {
  const {
    q = "",
    following = [],
    friendIds = [],
    viewerId,
    isAdmin = false,
    hasMedia,
    mediaType,
    mediaTypes,
    start,
    limit,
    size: legacySize,
  } = options;

  const from = Math.max(0, start ?? 0);
  const size = limit ?? legacySize ?? 20;

  const baseQuery =
    q.trim().length > 0
      ? {
          multi_match: {
            query: q,
            fields: [
              "title^4",
              "title.ngram^3",
              "content^3",
              "content.ngram^2",
              "hashtags^5",
              "hashtags.text^4",
              "author_fullname",
              "author_username",
            ],
          },
        }
      : { match_all: {} };

  const visibilityFilter = buildVisibilityFilter(viewerId, isAdmin, friendIds);
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });

  const filters: any[] = [];
  if (visibilityFilter) filters.push(visibilityFilter);
  if (mediaFilter) filters.push(mediaFilter);

  const esQuery =
    filters.length > 0
      ? { bool: { must: baseQuery, filter: filters } }
      : baseQuery;

  const result = await esClient.search({
    index: POSTS_INDEX,
    from,
    size,
    query: {
      function_score: {
        query: esQuery,
        functions: [
          {
            exp: {
              created_at: { origin: "now", scale: "2d", decay: 0.5 },
            },
          },
          {
            script_score: {
              script: buildEngagementScript(),
            },
          },
          ...(following.length
            ? [
                {
                  filter: { terms: { author_id: following } },
                  weight: 1.5,
                },
              ]
            : []),
        ],
        score_mode: "sum",
        boost_mode: "sum",
      },
    },
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  const total =
    typeof result.hits.total === "number"
      ? result.hits.total
      : result.hits.total?.value ?? 0;

  return {
    from,
    size,
    total,
    items: result.hits.hits.map((hit: any) => mapPostHit(hit, viewerId)),
  };
}

// ===================== HOT FEED =====================
export async function getHotFeed(options: {
  following?: string[];
  friendIds?: string[];
  viewerId?: string;
  isAdmin?: boolean;

  hasMedia?: boolean;
  mediaType?: string;
  mediaTypes?: string[];

  start?: number;
  limit?: number;
  size?: number;
}) {
  const {
    following = [],
    friendIds = [],
    viewerId,
    isAdmin = false,
    hasMedia,
    mediaType,
    mediaTypes,
    start,
    limit,
    size: legacySize,
  } = options;

  const from = Math.max(0, start ?? 0);
  const size = limit ?? legacySize ?? 50;

  const visibilityFilter = buildVisibilityFilter(viewerId, isAdmin, friendIds);
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });

  const filters: any[] = [];
  if (visibilityFilter) filters.push(visibilityFilter);
  if (mediaFilter) filters.push(mediaFilter);

  const baseQuery =
    filters.length > 0
      ? {
          bool: {
            must: { match_all: {} },
            filter: filters,
          },
        }
      : { match_all: {} };

  const result = await esClient.search({
    index: POSTS_INDEX,
    from,
    size,
    query: {
      function_score: {
        query: baseQuery,

        functions: [
          // ⭐ Score chính: Facebook ranking (engagement + recency)
          {
            script_score: {
              script: buildFacebookScoreScript(),
            },
          },

          // ⭐ Ưu tiên bài của chính mình (24h)
          ...(viewerId
            ? [
                {
                  filter: {
                    bool: {
                      must: [
                        { term: { author_id: viewerId } },
                        { range: { created_at: { gte: "now-24h" } } },
                      ],
                    },
                  },
                  weight: 15,
                },
              ]
            : []),

          // ⭐ Ưu tiên bạn bè (friendIds)
          ...(friendIds.length
            ? [
                {
                  filter: { terms: { author_id: friendIds } },
                  weight: 10,
                },
              ]
            : []),

          // ⭐ Ưu tiên người follow
          ...(following.length
            ? [
                {
                  filter: { terms: { author_id: following } },
                  weight: 5,
                },
              ]
            : []),
        ],

        score_mode: "sum",
        boost_mode: "sum",
      },
    },

    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  const total =
    typeof result.hits.total === "number"
      ? result.hits.total
      : result.hits.total?.value ?? 0;

  return {
    from,
    size,
    total,
    items: result.hits.hits.map((hit: any) => mapPostHit(hit, viewerId)),
  };
}

// ===================== SEARCH BY HASHTAG =====================

export async function searchByHashtag(
  tag: string,
  options?: {
    viewerId?: string;
    isAdmin?: boolean;
    friendIds?: string[];

    hasMedia?: boolean;
    mediaType?: string;
    mediaTypes?: string[];

    start?: number;
    limit?: number;
    size?: number;
  }
) {
  const raw = tag || "";
  const trimmed = raw.trim();
  if (!trimmed) {
    return { from: 0, size: 0, total: 0, items: [] };
  }

  const clean = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;

  const viewerId = options?.viewerId;
  const isAdmin = options?.isAdmin ?? false;
  const friendIds = options?.friendIds ?? [];
  const hasMedia = options?.hasMedia;
  const mediaType = options?.mediaType;
  const mediaTypes = options?.mediaTypes;
  const from = Math.max(0, options?.start ?? 0);
  const size = options?.limit ?? options?.size ?? 20;

  const visibilityFilter = buildVisibilityFilter(viewerId, isAdmin, friendIds);
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });

  const filters: any[] = [];
  if (visibilityFilter) filters.push(visibilityFilter);
  if (mediaFilter) filters.push(mediaFilter);

  const boolQuery: any = {
    must: {
      term: { hashtags: clean.toLowerCase() },
    },
  };

  if (filters.length > 0) {
    boolQuery.filter = filters;
  }

  const result = await esClient.search({
    index: POSTS_INDEX,
    from,
    size,
    query: { bool: boolQuery },
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  const total =
    typeof result.hits.total === "number"
      ? result.hits.total
      : result.hits.total?.value ?? 0;

  return {
    from,
    size,
    total,
    items: result.hits.hits.map((hit: any) => mapPostHit(hit, viewerId)),
  };
}

// ===================== GET POST BY ID =====================

export async function getPostById(
  postId: string,
  options?: {
    viewerId?: string;
    isAdmin?: boolean;
    friendIds?: string[];

    hasMedia?: boolean;
    mediaType?: string;
    mediaTypes?: string[];
  }
) {
  const viewerId = options?.viewerId;
  const isAdmin = options?.isAdmin ?? false;
  const friendIds = options?.friendIds ?? [];
  const hasMedia = options?.hasMedia;
  const mediaType = options?.mediaType;
  const mediaTypes = options?.mediaTypes;

  const visibilityFilter = buildVisibilityFilter(viewerId, isAdmin, friendIds);
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });

  const filters: any[] = [{ term: { id: postId } }];
  if (visibilityFilter) filters.push(visibilityFilter);
  if (mediaFilter) filters.push(mediaFilter);

  const result = await esClient.search({
    index: POSTS_INDEX,
    size: 1,
    query: {
      bool: {
        filter: filters,
      },
    },
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  if (!result.hits.hits.length) {
    return { found: false, item: null };
  }

  return {
    found: true,
    item: mapPostHit(result.hits.hits[0], viewerId),
  };
}

// ===================== SEARCH OWN POSTS =====================

export async function searchOwnPosts(options: {
  q?: string;
  viewerId: string;

  hasMedia?: boolean;
  mediaType?: string;
  mediaTypes?: string[];

  start?: number;
  limit?: number;
}) {
  const {
    q = "",
    viewerId,
    hasMedia,
    mediaType,
    mediaTypes,
    start = 0,
    limit = 20,
  } = options;

  const filters: any[] = [
    { term: { author_id: viewerId } }, // chỉ bài viết của mình
  ];

  // media filter (nếu có)
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });
  if (mediaFilter) filters.push(mediaFilter);

  const mustQueries: any[] = [];

  if (q.trim().length > 0) {
    mustQueries.push({
      multi_match: {
        query: q,
        fields: [
          "title^4",
          "title.ngram^3",
          "content^3",
          "content.ngram^2",
          "hashtags^5",
          "hashtags.text^4",
          "author_fullname",
          "author_username",
        ],
      },
    });
  } else {
    mustQueries.push({ match_all: {} });
  }

  const esQuery = {
    bool: {
      must: mustQueries,
      filter: filters,
    },
  };

  const result = await esClient.search({
    index: POSTS_INDEX,
    from: start,
    size: limit,

    sort: [
      { created_at: { order: "desc" } }, // 🔥 SORT BÀI MỚI NHẤT
    ],

    query: esQuery,
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  return {
    from: start,
    size: limit,
    total: result.hits.total,
    items: result.hits.hits.map((hit) => mapPostHit(hit, viewerId)),
  };
}

// ===================== SEARCH POSTS BY USER =====================

export async function searchPostsByUserId(options: {
  q?: string;
  userId: string;
  viewerId?: string;
  isAdmin?: boolean;

  hasMedia?: boolean;
  mediaType?: string;
  mediaTypes?: string[];

  friendIds?: string[];

  start?: number;
  limit?: number;
}) {
  const {
    q = "",
    userId,
    viewerId,
    isAdmin = false,
    friendIds = [],
    hasMedia,
    mediaType,
    mediaTypes,
    start = 0,
    limit = 20,
  } = options;

  const isOwner = viewerId === userId;

  const filters: any[] = [{ term: { author_id: userId } }];

  // visibility filter nếu không phải chủ profile
  if (!isOwner) {
    const visibilityFilter = buildVisibilityFilter(
      viewerId,
      isAdmin,
      friendIds
    );
    if (visibilityFilter) filters.push(visibilityFilter);
  }

  // media filter
  const mediaFilter = buildMediaFilter({ hasMedia, mediaType, mediaTypes });
  if (mediaFilter) filters.push(mediaFilter);

  const mustQueries: any[] = [];

  if (q.trim().length > 0) {
    mustQueries.push({
      multi_match: {
        query: q,
        fields: [
          "title^4",
          "title.ngram^3",
          "content^3",
          "content.ngram^2",
          "hashtags^5",
          "hashtags.text^4",
          "author_fullname",
          "author_username",
        ],
      },
    });
  } else {
    mustQueries.push({ match_all: {} });
  }

  const esQuery = {
    bool: {
      must: mustQueries,
      filter: filters,
    },
  };

  const result = await esClient.search({
    index: POSTS_INDEX,
    from: start,
    size: limit,

    sort: [
      { created_at: { order: "desc" } }, // 🔥 SORT BÀI MỚI NHẤT
    ],

    query: esQuery,
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        title: {},
        "title.ngram": {},
        content: {},
        "content.ngram": {},
        hashtags: {},
        "hashtags.text": {},
      },
    },
  });

  return {
    from: start,
    size: limit,
    total: result.hits.total,
    items: result.hits.hits.map((hit) => mapPostHit(hit, viewerId)),
  };
}
