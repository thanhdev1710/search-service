import { esClient } from "./esClient";
import {
  USERS_INDEX,
  POSTS_INDEX,
  usersIndexBody,
  postsIndexBody,
} from "./indices";

export async function initIndices() {
  // USERS
  const usersExists = await esClient.indices.exists({ index: USERS_INDEX });
  if (!usersExists) {
    await esClient.indices.create({
      index: USERS_INDEX,
      ...usersIndexBody,
    });
    console.log(`✅ Created index: ${USERS_INDEX}`);
  }

  // POSTS
  const postsExists = await esClient.indices.exists({ index: POSTS_INDEX });
  if (!postsExists) {
    await esClient.indices.create({
      index: POSTS_INDEX,
      ...postsIndexBody,
    });
    console.log(`✅ Created index: ${POSTS_INDEX}`);
  }
}
