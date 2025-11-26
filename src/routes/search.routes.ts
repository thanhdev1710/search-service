import { Router } from "express";
import { searchUsers, suggestUsernames } from "../services/userSearch.service";
import {
  searchPosts,
  getHotFeed,
  searchByHashtag,
  getPostById,
  searchOwnPosts,
  searchPostsByUserId,
} from "../services/postSearch.service";
import { getAuthContext } from "../utils/authContext";
import { verifyToken } from "../middleware/jwt";

const router = Router();

router.use(verifyToken);

// ===== Helpers =====
const parseCsv = (val?: string): string[] =>
  (val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const parseBool = (val: any): boolean =>
  val === "1" || val === "true" || val === 1 || val === true;

/**
 * @openapi
 * /search/users:
 *   get:
 *     summary: Tìm kiếm người dùng theo từ khoá
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         required: true
 *         description: Từ khoá (username, fullname, bio, ...)
 *     responses:
 *       200:
 *         description: Danh sách user
 */
router.get("/search/users", async (req, res) => {
  try {
    const q = ((req.query.q as string) || "").trim();
    const data = await searchUsers(q);
    res.json(data);
  } catch (err) {
    console.error("[/search/users] error", err);
    res.status(500).json({ message: "Search users failed" });
  }
});

/**
 * @openapi
 * /search/users/suggest:
 *   get:
 *     summary: Gợi ý username theo prefix
 */
router.get("/search/users/suggest", async (req, res) => {
  try {
    const q = ((req.query.q as string) || "").trim();
    const data = await suggestUsernames(q);
    res.json(data);
  } catch (err) {
    console.error("[/search/users/suggest] error", err);
    res.status(500).json({ message: "Suggest usernames failed" });
  }
});

/**
 * @openapi
 * /search/posts:
 *   get:
 *     summary: Tìm kiếm bài viết (tôn trọng visibility, friends, private)
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *       - in: query
 *         name: following
 *         schema: { type: string }
 *         description: "Danh sách author_id đang follow, phân cách bằng dấu phẩy"
 *       - in: query
 *         name: friends
 *         schema: { type: string }
 *         description: "Danh sách friend_id song phương, phân cách bằng dấu phẩy"
 *       - in: query
 *         name: start
 *         schema: { type: integer }
 *         description: "Offset (mặc định 0)"
 *       - in: query
 *         name: limit
 *         schema: { type: integer }
 *         description: "Số lượng mỗi page (mặc định 20)"
 *       - in: query
 *         name: hasMedia
 *         schema: { type: boolean }
 *         description: "Chỉ lấy post có media"
 *       - in: query
 *         name: mediaType
 *         schema: { type: string }
 *         description: "Lọc theo 1 loại media, VD: IMAGE, VIDEO"
 *       - in: query
 *         name: mediaTypes
 *         schema: { type: string }
 *         description: "Nhiều mediaType, phân cách dấu phẩy"
 *       - in: header
 *         name: x-user-id
 *         schema: { type: string }
 *       - in: header
 *         name: x-user-role
 *         schema: { type: string }
 */
router.get("/search/posts", async (req, res) => {
  try {
    const q = ((req.query.q as string) || "").trim();

    const start = req.query.start ? Number(req.query.start) : 0;
    const limit = req.query.limit ? Number(req.query.limit) : 20;

    const hasMedia =
      typeof req.query.hasMedia !== "undefined"
        ? parseBool(req.query.hasMedia)
        : undefined;

    const mediaType = (req.query.mediaType as string) || undefined;
    const mediaTypes = parseCsv(req.query.mediaTypes as string);

    const { viewerId, isAdmin } = getAuthContext(req);

    const onlyMe = parseBool(req.query.onlyMe);
    const userId = (req.query.userId as string) || undefined;

    // ===============================
    // 1) 🔵 Search bài viết của chính mình
    // ===============================
    if (onlyMe && viewerId) {
      const data = await searchOwnPosts({
        q,
        viewerId,
        start,
        limit,
        hasMedia,
        mediaType,
        mediaTypes: mediaTypes.length ? mediaTypes : undefined,
      });

      return res.json(data);
    }

    // ===============================
    // 2) 🟢 Search bài viết theo userId
    // ===============================
    if (userId) {
      const friendIds = parseCsv(req.query.friends as string);

      const data = await searchPostsByUserId({
        q,
        userId,
        viewerId,
        friendIds,
        isAdmin,
        start,
        limit,
        hasMedia,
        mediaType,
        mediaTypes: mediaTypes.length ? mediaTypes : undefined,
      });

      return res.json(data);
    }

    // ===============================
    // 3) 🔥 Search bài viết toàn hệ thống (Global Feed)
    // ===============================
    const following = parseCsv(req.query.following as string);
    const friendIds = parseCsv(req.query.friends as string);

    const data = await searchPosts({
      q,
      following,
      friendIds,
      viewerId,
      isAdmin,
      start,
      limit,
      hasMedia,
      mediaType,
      mediaTypes: mediaTypes.length ? mediaTypes : undefined,
    });

    res.json(data);
  } catch (err) {
    console.error("[/search/posts] error", err);
    res.status(500).json({ message: "Search posts failed" });
  }
});

/**
 * @openapi
 * /search/hot:
 *   get:
 *     summary: Lấy danh sách bài viết hot (time-decay + engagement + ưu tiên follow)
 */
router.get("/search/hot", async (req, res) => {
  try {
    const userId = req.query.userId as string | undefined;
    const following = parseCsv(req.query.following as string);
    const friendIds = parseCsv(req.query.friends as string);

    const start = req.query.start ? Number(req.query.start) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;

    const hasMedia =
      typeof req.query.hasMedia !== "undefined"
        ? parseBool(req.query.hasMedia)
        : undefined;
    const mediaType = (req.query.mediaType as string) || undefined;
    const mediaTypes = parseCsv(req.query.mediaTypes as string);

    const { viewerId, isAdmin } = getAuthContext(req);

    const data = await getHotFeed({
      following,
      friendIds,
      viewerId: userId || viewerId,
      isAdmin,
      start,
      limit,
      hasMedia,
      mediaType,
      mediaTypes: mediaTypes.length ? mediaTypes : undefined,
    });

    res.json(data);
  } catch (err) {
    console.error("[/search/hot] error", err);
    res.status(500).json({ message: "Get hot feed failed" });
  }
});

/**
 * @openapi
 * /search/posts/hashtag:
 *   get:
 *     summary: Tìm bài viết theo hashtag (tôn trọng visibility)
 */
router.get("/search/posts/hashtag", async (req, res) => {
  try {
    const q = ((req.query.q as string) || "").trim();
    const friendIds = parseCsv(req.query.friends as string);

    const start = req.query.start ? Number(req.query.start) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;

    const hasMedia =
      typeof req.query.hasMedia !== "undefined"
        ? parseBool(req.query.hasMedia)
        : undefined;
    const mediaType = (req.query.mediaType as string) || undefined;
    const mediaTypes = parseCsv(req.query.mediaTypes as string);

    const { viewerId, isAdmin } = getAuthContext(req);

    const data = await searchByHashtag(q, {
      viewerId,
      isAdmin,
      friendIds,
      start,
      limit,
      hasMedia,
      mediaType,
      mediaTypes: mediaTypes.length ? mediaTypes : undefined,
    });

    res.json(data);
  } catch (err) {
    console.error("[/search/posts/hashtag] error", err);
    res.status(500).json({ message: "Search by hashtag failed" });
  }
});

/**
 * @openapi
 * /admin/search/posts:
 *   get:
 *     summary: Admin search tất cả bài viết (bỏ qua visibility)
 */
router.get("/admin/search/posts", async (req, res) => {
  try {
    const { isAdmin } = getAuthContext(req);
    if (!isAdmin) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const q = ((req.query.q as string) || "").trim();
    const start = req.query.start ? Number(req.query.start) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;

    const hasMedia =
      typeof req.query.hasMedia !== "undefined"
        ? parseBool(req.query.hasMedia)
        : undefined;
    const mediaType = (req.query.mediaType as string) || undefined;
    const mediaTypes = parseCsv(req.query.mediaTypes as string);

    const data = await searchPosts({
      q,
      start,
      limit: limit ?? 50,
      isAdmin: true,
      hasMedia,
      mediaType,
      mediaTypes: mediaTypes.length ? mediaTypes : undefined,
    });

    res.json(data);
  } catch (err) {
    console.error("[/admin/search/posts] error", err);
    res.status(500).json({ message: "Admin search posts failed" });
  }
});

router.get("/search/posts/:id", async (req, res) => {
  try {
    const { viewerId, isAdmin } = getAuthContext(req);
    const friendIds = ((req.query.friends as string) || "")
      .split(",")
      .filter(Boolean);

    const data = await getPostById(req.params.id, {
      viewerId,
      isAdmin,
      friendIds,
    });

    if (!data.found) {
      return res.status(404).json({ message: "Post not found or not visible" });
    }

    res.json(data.item);
  } catch (err) {
    console.error("[/search/posts/:id] error", err);
    res.status(500).json({ message: "Get post by id failed" });
  }
});

export default router;
