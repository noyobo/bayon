export type Layer = 'C' | 'E' | 'L' | 'W';

export type TreeNode = {
  id: string;
  label: string;
  layer?: Layer;
  children?: TreeNode[];
};

/** Convert product JSON tree → Markdown outline for ```markmap fences. */
export function featureTreeToMarkdown(node: TreeNode, depth = 1): string {
  const heading = '#'.repeat(Math.min(depth, 6));
  const tag = node.layer ? ` \`${node.layer}\`` : '';
  const line = `${heading} ${node.label}${tag}`;
  const kids = (node.children ?? [])
    .map((child) => featureTreeToMarkdown(child, depth + 1))
    .join('\n');
  return kids ? `${line}\n${kids}` : line;
}
