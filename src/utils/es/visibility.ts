// utils/es/visibility.ts

/**
 * Build filter visibility cho Elasticsearch
 * - public: ai cũng thấy
 * - friends: chỉ bạn bè + chính chủ
 * - private: chỉ chính chủ
 */
export function buildVisibilityFilter(
  viewerId?: string,
  isAdmin?: boolean,
  friendIds: string[] = []
) {
  if (isAdmin) {
    // Admin thấy tất cả, không filter visibility
    return undefined;
  }

  if (viewerId) {
    const should: any[] = [
      // Public: luôn cho phép
      { term: { visibility: "public" } },

      // Private: chỉ cho phép nếu là author
      {
        bool: {
          must: [
            { term: { visibility: "private" } },
            { term: { author_id: viewerId } },
          ],
        },
      },

      // Friends: author là bạn hoặc chính mình
      {
        bool: {
          must: [{ term: { visibility: "friends" } }],
          should: [
            { term: { author_id: viewerId } },
            ...(friendIds.length ? [{ terms: { author_id: friendIds } }] : []),
          ],
          minimum_should_match: 1,
        },
      },
    ];

    return {
      bool: {
        should,
        minimum_should_match: 1,
      },
    };
  }

  // Chưa đăng nhập => chỉ thấy public
  return { term: { visibility: "public" } };
}
