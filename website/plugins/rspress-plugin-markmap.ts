import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RemarkCodeBlockToGlobalComponentPluginFactory } from 'rspress-plugin-devkit';

const pluginDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Rspress plugin: turn ```markmap fences into <MarkmapRender code="..." />.
 * Same pattern as rspress-plugin-mermaid.
 */
export default function rspressPluginMarkmap() {
  const factory = new RemarkCodeBlockToGlobalComponentPluginFactory({
    components: [
      {
        lang: 'markmap',
        componentPath: path.join(pluginDir, '../components/MarkmapRender.tsx'),
        childrenProvider() {
          return [];
        },
        propsProvider(code: string) {
          return { code };
        },
      },
    ],
  });

  return {
    name: 'rspress-plugin-markmap',
    markdown: {
      remarkPlugins: [factory.remarkPlugin],
      globalComponents: factory.mdxComponents,
    },
    builderConfig: factory.builderConfig,
  };
}
