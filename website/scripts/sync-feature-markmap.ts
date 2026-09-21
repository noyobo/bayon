import tree from '../components/feature-tree.json';
import {
  featureTreeToMarkdown,
  type TreeNode,
} from '../components/featureTreeToMarkdown';

const body = featureTreeToMarkdown(tree as TreeNode).trimEnd();

await Bun.write(
  new URL('../components/feature-tree.markmap.md', import.meta.url),
  `${body}\n`,
);

const page = `---
description: Bayon feature mindmap rendered via markmap fenced blocks.
pageType: doc-wide
sidebar: false
outline: false
---

# 功能思维脑图

\`C\` Core · \`E\` Enhance · \`L\` Later · \`W\` Won't · [能力地图](./capability-map) · 数据 \`website/components/feature-tree.json\`

\`\`\`markmap
${body}
\`\`\`

<details>
<summary>操作说明与维护</summary>

| 操作 | 作用 |
| --- | --- |
| 拖拽 | 平移 |
| 滚轮 | 缩放 |
| 点击节点圆点 | 展开 / 收起 |
| Fit | 重新适应视口 |

默认展开两层。改 JSON 后：\`cd website && bun run sync:markmap\`。

任意文档可写 markmap 围栏（与 mermaid 同理）：

\`\`\`\`md
\`\`\`markmap
# Root
## Child
### Leaf \`C\`
\`\`\`
\`\`\`\`

</details>
`;

await Bun.write(
  new URL('../docs/zh/product/feature-mindmap.mdx', import.meta.url),
  page,
);
console.log('Synced feature-tree → markmap.md + feature-mindmap.mdx');
