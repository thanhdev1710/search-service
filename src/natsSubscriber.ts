import { connect, JSONCodec } from "nats";
import { esClient } from "./esClient";
import { USERS_INDEX, POSTS_INDEX } from "./indices";

const jc = JSONCodec();

export async function startNats() {
  const nc = await connect({ servers: process.env.NATS_URL! });

  // ========== USER EVENTS ==========
  (async () => {
    const subUser = nc.subscribe("user.*");
    console.log("👂 Subscribed: user.*");

    for await (const m of subUser) {
      const event = m.subject; // user.created | user.updated | user.deleted
      const data = jc.decode(m.data) as any;

      try {
        if (event === "user.created" || event === "user.updated") {
          await esClient.index({
            index: USERS_INDEX,
            id: data.id,
            document: {
              id: data.id,
              username: data.username,
              fullname: data.fullname,
              bio: data.bio || "",
              avatar_url: data.avatar_url || "",
              interests: data.interests || [],
              course: data.course || "",
              major: data.major || "",
              followers: data.followers ?? 0,
              following: data.following ?? 0,
              mutual_friend_count: data.mutual_friend_count ?? 0,
            },
          });
          console.log(`✅ [${event}] indexed user ${data.id}`);
        }

        if (event === "user.deleted") {
          await esClient
            .delete({
              index: USERS_INDEX,
              id: data.id,
            })
            .catch(() => {});
          console.log(`✅ [${event}] deleted user ${data.id} from index`);
        }
      } catch (err) {
        console.error(`❌ Error handling ${event} for user`, data, err);
      }
    }
  })();

  // ========== POST EVENTS ==========
  (async () => {
    const subPost = nc.subscribe("post.*");
    console.log("👂 Subscribed: post.*");

    for await (const m of subPost) {
      const event = m.subject; // post.created / post.updated / post.deleted / post.engagement.updated
      const data = jc.decode(m.data) as any;

      console.log({ event, data });

      try {
        if (event === "post.created" || event === "post.updated") {
          await esClient.index({
            index: POSTS_INDEX,
            id: data.id,
            document: {
              id: data.id,

              author_id: data.author_id,
              author_username: data.author_username,
              author_fullname: data.author_fullname,
              author_avatar: data.author_avatar,

              title: data.title || "",
              content: data.content || "",

              hashtags: data.hashtags || [],

              // media: [{ mediaUrl, mediaType }]
              media: Array.isArray(data.media) ? data.media : [],

              post_type: data.post_type || null,
              expired_at: data.expired_at || null,

              created_at: data.created_at,
              updated_at: data.updated_at,
              visibility: data.visibility || "public",

              like_count: data.like_count ?? 0,
              comment_count: data.comment_count ?? 0,
              share_count: data.share_count ?? 0,
            },
          });

          console.log(`✅ [${event}] indexed post ${data.id}`);
        }

        if (event === "post.deleted") {
          await esClient
            .delete({
              index: POSTS_INDEX,
              id: data.id,
            })
            .catch(() => {});
          console.log(`✅ [${event}] deleted post ${data.id} from index`);
        }

        if (event === "post.engagement") {
          await esClient.update({
            index: POSTS_INDEX,
            id: data.id,
            script: {
              source: `
                if (params.like_count != null) ctx._source.like_count = params.like_count;
                if (params.comment_count != null) ctx._source.comment_count = params.comment_count;
                if (params.share_count != null) ctx._source.share_count = params.share_count;
              `,
              params: {
                like_count: data.like_count,
                comment_count: data.comment_count,
                share_count: data.share_count,
              },
            },
          });

          console.log(`✅ [${event}] updated engagement for post ${data.id}`);
        }
      } catch (err) {
        console.error(`❌ Error handling ${event} for post`, data, err);
      }
    }
  })();

  console.log("✅ SearchService subscribed NATS OK");
}
