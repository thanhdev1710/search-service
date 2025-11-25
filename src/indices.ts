export const USERS_INDEX = "users_index";
export const POSTS_INDEX = "posts_index";

export const usersIndexBody = {
  settings: {
    analysis: {
      filter: {
        vi_ascii_folding: {
          type: "asciifolding",
          preserve_original: true,
        },
        edge_ngram_filter: {
          type: "edge_ngram",
          min_gram: 2,
          max_gram: 20,
        },
      },
      analyzer: {
        vi_search: {
          tokenizer: "standard",
          filter: ["lowercase", "vi_ascii_folding"],
        },
        vi_edge_ngram: {
          tokenizer: "standard",
          filter: ["lowercase", "vi_ascii_folding", "edge_ngram_filter"],
        },
      },
    },
  },
  mappings: {
    properties: {
      id: { type: "keyword" },

      username: {
        type: "keyword",
        fields: {
          text: {
            type: "text",
            analyzer: "vi_edge_ngram",
            search_analyzer: "vi_search",
          },
        },
      },

      fullname: {
        type: "text",
        analyzer: "vi_search",
      },

      bio: {
        type: "text",
        analyzer: "vi_search",
      },

      avatar_url: { type: "keyword" },

      interests: { type: "keyword" },

      course: { type: "keyword" },
      major: { type: "keyword" },

      followers: { type: "integer" },
      following: { type: "integer" },
      mutual_friend_count: { type: "integer" },
    },
  },
};

export const postsIndexBody = {
  settings: {
    analysis: {
      filter: {
        vi_ascii_folding: {
          type: "asciifolding",
          preserve_original: true,
        },
        edge_ngram_filter: {
          type: "edge_ngram",
          min_gram: 2,
          max_gram: 20,
        },
      },
      analyzer: {
        vi_search: {
          tokenizer: "standard",
          filter: ["lowercase", "vi_ascii_folding"],
        },
        vi_edge_ngram: {
          tokenizer: "standard",
          filter: ["lowercase", "vi_ascii_folding", "edge_ngram_filter"],
        },
      },
    },
  },
  mappings: {
    properties: {
      id: { type: "keyword" },

      // ===== AUTHOR =====
      author_id: { type: "keyword" },
      author_avatar: { type: "keyword" },
      author_username: {
        type: "keyword",
        fields: {
          text: {
            type: "text",
            analyzer: "vi_edge_ngram",
            search_analyzer: "vi_search",
          },
        },
      },
      author_fullname: {
        type: "text",
        analyzer: "vi_search",
      },

      // ===== TITLE =====
      title: {
        type: "text",
        analyzer: "vi_search",
        fields: {
          ngram: {
            type: "text",
            analyzer: "vi_edge_ngram",
            search_analyzer: "vi_search",
          },
        },
      },

      // ===== CONTENT =====
      content: {
        type: "text",
        analyzer: "vi_search",
        fields: {
          ngram: {
            type: "text",
            analyzer: "vi_edge_ngram",
            search_analyzer: "vi_search",
          },
        },
      },

      // ===== HASHTAGS =====
      hashtags: {
        type: "keyword",
        fields: {
          text: {
            type: "text",
            analyzer: "vi_edge_ngram",
            search_analyzer: "vi_search",
          },
        },
      },

      // ===== MEDIA (từ mediaUrls) =====
      media: {
        type: "nested",
        properties: {
          mediaUrl: { type: "keyword" },
          mediaType: { type: "keyword" }, // IMAGE | VIDEO | ...
        },
      },

      // ===== META =====
      post_type: { type: "keyword" }, // PostTypeEnum
      expired_at: { type: "date" },

      created_at: { type: "date" },
      updated_at: { type: "date" },

      // public | friends | private
      visibility: { type: "keyword" },

      like_count: { type: "integer" },
      comment_count: { type: "integer" },
      share_count: { type: "integer" },
    },
  },
};
