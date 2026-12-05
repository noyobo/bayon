import type { HttpResponse } from '../ai/types';

export interface AccountRepositoryResponse extends HttpResponse {
  link?: string | null | undefined;
  nextPage?: string | null | undefined;
}

export interface SavedAccountRef {
  host: string;
  username: string;
}

export interface AccountRepository {
  fullName: string;
  cloneUrl: string;
}

type BitbucketCursor = {
  kind: 'bitbucket';
  workspacePage: string | null;
  workspaces: string[];
  repositoryPage: string | null;
};

export type RepositoryCursor = { kind: 'github' | 'gitlab'; url: string } | BitbucketCursor;

export interface AccountRepositoryPage {
  repositories: AccountRepository[];
  next: RepositoryCursor | null;
}

const bitbucketApi = 'https://api.bitbucket.org/2.0';
const pageSize = 100;
const workspaceList = `${bitbucketApi}/user/workspaces?pagelen=${pageSize}`;
const forgeDetails = {
  github: { label: 'GitHub', scopes: 'Metadata and Contents read access' },
  gitlab: { label: 'GitLab', scopes: 'read_api (or api) and repository read access' },
  bitbucket: {
    label: 'Bitbucket',
    scopes: 'read:workspace:bitbucket and read:repository:bitbucket',
  },
};

function linkNext(link: string | null | undefined): string | undefined {
  return link?.match(/<([^>]+)>\s*;\s*rel="next"/)?.[1];
}

function resolvePage(current: string, next: string | null | undefined): string | null {
  if (!next) return null;
  const original = new URL(current);
  const target = new URL(next, original);
  if (
    target.origin !== original.origin ||
    target.pathname !== original.pathname ||
    target.username ||
    target.password ||
    target.hash ||
    target.href === original.href
  ) {
    throw new Error('The provider returned an invalid repository pagination link.');
  }
  return target.href;
}

function gitlabNext(current: string, response: AccountRepositoryResponse): string | null {
  const link = linkNext(response.link);
  if (!response.nextPage && !link) return null;
  const resolved = response.nextPage ? null : resolvePage(current, link);
  const next = response.nextPage || (resolved && new URL(resolved).searchParams.get('page'));
  const url = new URL(current);
  if (
    !next ||
    !/^\d+$/.test(next) ||
    !Number.isSafeInteger(Number(next)) ||
    Number(next) <= Number(url.searchParams.get('page'))
  ) {
    throw new Error('GitLab returned an invalid repository page number.');
  }
  url.searchParams.set('page', next);
  return url.href;
}

function repositoryPage(
  names: unknown[],
  origin: string,
  next: RepositoryCursor | null,
): AccountRepositoryPage {
  const repositories: AccountRepository[] = [];
  for (const fullName of names) {
    if (typeof fullName !== 'string') continue;
    const segments = fullName.split('/');
    if (
      segments.length < 2 ||
      segments.some(
        (segment) =>
          !segment || segment === '.' || segment === '..' || /[\\\u0000-\u001f]/.test(segment),
      )
    )
      continue;
    repositories.push({
      fullName,
      cloneUrl: `${origin}/${segments.map(encodeURIComponent).join('/')}.git`,
    });
  }
  return { repositories, next };
}

type RepositoryRequest = (
  url: string,
) => Promise<{ data: unknown; response: AccountRepositoryResponse }>;

async function bitbucketRepositories(
  get: RepositoryRequest,
  origin: string,
  cursor: BitbucketCursor,
): Promise<AccountRepositoryPage> {
  let { workspacePage, workspaces, repositoryPage: page } = cursor;
  if (workspaces.length === 0 && workspacePage) {
    const { data } = await get(workspacePage);
    const result = data as { values?: { workspace?: { slug?: string } }[]; next?: string };
    if (!Array.isArray(result?.values))
      throw new Error('Bitbucket returned an invalid workspace list.');
    workspaces = result.values.flatMap((entry) => {
      const slug = entry?.workspace?.slug;
      return typeof slug === 'string' && slug ? [slug] : [];
    });
    workspacePage = resolvePage(workspacePage, result.next);
  }

  const workspace = workspaces[0];
  if (!workspace) {
    return {
      repositories: [],
      next: workspacePage
        ? { kind: 'bitbucket', workspaces, workspacePage, repositoryPage: null }
        : null,
    };
  }
  page ??= `${bitbucketApi}/user/workspaces/${encodeURIComponent(workspace)}/permissions/repositories?pagelen=${pageSize}`;
  const { data } = await get(page);
  const result = data as { values?: { repository?: { full_name?: string } }[]; next?: string };
  if (!Array.isArray(result?.values))
    throw new Error('Bitbucket returned an invalid repository list.');
  page = resolvePage(page, result.next);
  if (!page) workspaces = workspaces.slice(1);
  return repositoryPage(
    result.values.map((entry) => entry?.repository?.full_name),
    origin,
    page || workspaces.length || workspacePage
      ? { kind: 'bitbucket', workspaces, workspacePage, repositoryPage: page }
      : null,
  );
}

export async function listAccountRepositories(
  account: { host: string; provider: string },
  request: (url: string) => Promise<AccountRepositoryResponse>,
  cursor?: RepositoryCursor | null,
): Promise<AccountRepositoryPage> {
  const kind = account.provider === 'gitlab-self' ? 'gitlab' : account.provider;
  if (kind !== 'github' && kind !== 'gitlab' && kind !== 'bitbucket') {
    throw new Error('Repository browsing is unavailable for this provider.');
  }
  const { label, scopes } = forgeDetails[kind];
  const origin = new URL(`https://${account.host}`).origin;
  const get: RepositoryRequest = async (url) => {
    const response = await request(url);
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `${label} refused repository access (${response.status}). Check the token and its ${scopes}.`,
      );
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`${label} could not list repositories (${response.status}).`);
    }
    try {
      return { data: JSON.parse(response.body), response };
    } catch {
      throw new Error(`${label} returned an unreadable repository list.`);
    }
  };
  if (kind === 'bitbucket') {
    return bitbucketRepositories(
      get,
      origin,
      cursor?.kind === kind
        ? cursor
        : { kind, workspacePage: workspaceList, workspaces: [], repositoryPage: null },
    );
  }
  const first =
    kind === 'github'
      ? `${origin === 'https://github.com' ? 'https://api.github.com' : `${origin}/api/v3`}/user/repos?per_page=${pageSize}&sort=pushed&direction=desc`
      : `${origin}/api/v4/projects?membership=true&simple=true&per_page=${pageSize}&order_by=last_activity_at&sort=desc&page=1`;
  const url = cursor?.kind === kind ? cursor.url : first;
  const { data, response } = await get(url);
  if (!Array.isArray(data)) throw new Error(`${label} returned an invalid repository list.`);
  const next =
    kind === 'gitlab' ? gitlabNext(url, response) : resolvePage(url, linkNext(response.link));
  return repositoryPage(
    data.map((entry) => (kind === 'github' ? entry?.full_name : entry?.path_with_namespace)),
    origin,
    next ? { kind, url: next } : null,
  );
}
