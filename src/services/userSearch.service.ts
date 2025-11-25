import { esClient } from "../esClient";
import { USERS_INDEX } from "../indices";

export async function searchUsers(q: string, limit = 10) {
  if (!q.trim()) return [];

  const result = await esClient.search({
    index: USERS_INDEX,
    size: limit,
    query: {
      multi_match: {
        query: q,
        fields: [
          "username.text^4",
          "username^3",
          "fullname^3",
          "bio",
          "interests",
          "major",
          "course",
        ],
      },
    },
    highlight: {
      pre_tags: ["<em>"],
      post_tags: ["</em>"],
      fields: {
        "username.text": {},
        fullname: {},
        bio: {},
      },
    },
  });

  return result.hits.hits.map((h: any) => ({
    id: h._source.id,
    ...h._source,
    highlight: h.highlight || {},
  }));
}

export async function suggestUsernames(prefix: string, limit = 5) {
  if (!prefix.trim()) return [];

  const result = await esClient.search({
    index: USERS_INDEX,
    size: limit,
    query: {
      prefix: {
        "username.text": prefix.toLowerCase(),
      },
    },
    _source: ["id", "username", "avatar_url"],
  });

  return result.hits.hits.map((h: any) => h._source);
}
