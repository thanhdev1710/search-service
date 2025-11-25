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
