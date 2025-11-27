export function buildEngagementScript(): string {
  return `
    double likes = doc['like_count'].size() == 0 ? 0 : doc['like_count'].value;
    double comments = doc['comment_count'].size() == 0 ? 0 : doc['comment_count'].value;
    double shares = doc['share_count'].size() == 0 ? 0 : doc['share_count'].value;
    return 4 * Math.log(1 + likes)
         + 6 * Math.log(1 + comments)
         + 8 * Math.log(1 + shares);
  `;
}

export function buildFacebookScoreScript() {
  return `
    double likes = doc['like_count'].size() == 0 ? 0 : doc['like_count'].value;
    double comments = doc['comment_count'].size() == 0 ? 0 : doc['comment_count'].value;
    double shares = doc['share_count'].size() == 0 ? 0 : doc['share_count'].value;

    long created = doc['created_at'].value.toInstant().toEpochMilli();
    long now = new Date().getTime();
    double ageHours = (now - created) / 3600000.0;

    // ↪ Engagement chất lượng (FB không dùng raw numbers)
    double engagement = Math.log(1 + (likes * 1 + comments * 3 + shares * 5));

    // ↪ Recency decay (ưu tiên bài mới cực mạnh)
    double freshness = 1 / Math.pow(ageHours + 1, 1.25);

    double score = engagement * freshness;

    // ↪ Nếu bài mới <12h + tương tác nhanh → boost mạnh (giống Facebook predictions)
    if (ageHours < 12 && engagement > 2) {
      score *= 2;
    }

    return score;
  `;
}
