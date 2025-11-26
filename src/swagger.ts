import swaggerJSDoc from "swagger-jsdoc";

const swaggerDefinition = {
  openapi: "3.0.0",
  info: {
    title: "Flamee Search Service API",
    version: "1.0.0",
    description:
      "API search người dùng & bài viết (Elasticsearch) cho mạng xã hội Flamee: hỗ trợ hot feed, visibility, friends, following, admin search.",
  },
  servers: [
    {
      url: "https://localhost:4002",
      description: "Local SearchService",
    },
  ],
  components: {
    securitySchemes: {
      // Mình mô tả theo kiểu header custom, không JWT decode tại đây
      UserIdHeader: {
        type: "apiKey",
        in: "header",
        name: "x-user-id",
        description:
          "ID người dùng hiện tại (được API Gateway set sau khi auth)",
      },
      UserRoleHeader: {
        type: "apiKey",
        in: "header",
        name: "x-user-role",
        description: "Vai trò người dùng (vd: admin)",
      },
    },
    schemas: {
      UserSearchResult: {
        type: "object",
        properties: {
          id: { type: "string" },
          username: { type: "string" },
          fullname: { type: "string" },
          avatar_url: { type: "string" },
          bio: { type: "string" },
          interests: { type: "array", items: { type: "string" } },
          course: { type: "string" },
          major: { type: "string" },
          followers: { type: "integer" },
          following: { type: "integer" },
          mutual_friend_count: { type: "integer" },
          highlight: { type: "object" },
        },
      },
      PostSearchResult: {
        type: "object",
        properties: {
          id: { type: "string" },
          author_id: { type: "string" },
          author_username: { type: "string" },
          author_fullname: { type: "string" },
          content: { type: "string" },
          hashtags: {
            type: "array",
            items: { type: "string" },
          },
          created_at: { type: "string", format: "date-time" },
          updated_at: { type: "string", format: "date-time" },
          visibility: {
            type: "string",
            enum: ["public", "friends", "private"],
          },
          like_count: { type: "integer" },
          comment_count: { type: "integer" },
          share_count: { type: "integer" },
          score: { type: "number" },
          highlight: { type: "object" },
        },
      },
    },
  },
};

export const swaggerOptions: swaggerJSDoc.Options = {
  swaggerDefinition,
  apis: ["./src/routes/*.ts"],
};

export const swaggerSpec = swaggerJSDoc(swaggerOptions);
