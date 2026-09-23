/** First letter of each word, for avatar placeholders. */
export function getInitials(name = ''): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('');
}
