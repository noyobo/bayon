import tree from './feature-tree.json';
import { featureTreeToMarkdown, type TreeNode } from './featureTreeToMarkdown';

const body = featureTreeToMarkdown(tree as TreeNode).trimEnd();
await Bun.write(new URL('./feature-tree.markmap.md', import.meta.url), `${body}\n`);
await Bun.write(
  new URL('./feature-mindmap.md', import.meta.url),
  `# 功能思维脑图

\`C\` Core · \`E\` Enhance · \`L\` Later · \`W\` Won't · [能力地图](./capability-map.md)

修改 [功能树](./feature-tree.json) 后在仓库根目录运行 \`bun docs/product/sync-feature-markmap.ts\`。可用 Markmap 打开 [大纲](./feature-tree.markmap.md)。

\`\`\`markmap
${body}
\`\`\`
`,
);
