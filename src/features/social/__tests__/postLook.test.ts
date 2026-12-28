import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

/** A post looks the same in every list: the card of the Home tab (owner's rule, RULES.md C.14). */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => ({ name: f.replaceAll('\\', '/'), text: readFileSync(join('src', f), 'utf8') }));
const using = (pattern: RegExp) => files.filter((f) => pattern.test(f.text)).map((f) => f.name).sort();

test('only the shared list and the page of a post draw the post card', () => {
  assert.deepEqual(using(/<PostCard\b/), ['features/social/components/PostList.tsx', 'features/social/screens/PostDetailScreen.tsx']);
});

test('the shared list gives the card nothing but the post, and the card has no option for another look', () => {
  const list = files.find((f) => f.name.endsWith('social/components/PostList.tsx'))!.text;
  assert.match(list, /<PostCard key=\{post\.id\} post=\{post\} \/>/);
  const card = files.find((f) => f.name.endsWith('social/components/PostCard.tsx'))!.text;
  const props = /interface PostCardProps \{([\s\S]*?)\n\}/.exec(card)![1]!;
  assert.deepEqual([...props.matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]), ['post', 'detail', 'onCommentPress', 'onDeleted']);
});

test('every screen that loads a list of posts shows it with the shared list', () => {
  const lists = using(/\buse(Feed|UserPosts|TagPosts|CommunityPosts)\(/);
  assert.deepEqual(lists, [
    'features/social/components/FeedSection.tsx',
    'features/social/components/UserPostsSection.tsx',
    'features/social/screens/CommunityPostsScreen.tsx',
    'features/social/screens/TagScreen.tsx',
  ]);
  for (const name of lists) assert.match(files.find((f) => f.name === name)!.text, /<PostList\b/, name);
});
