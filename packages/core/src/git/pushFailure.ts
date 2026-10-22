export interface PushFailure {
  kind: 'protected_branch' | 'repository_rules' | 'server_rejected' | 'other';
  title: string;
  description: string;
  details: string;
}

export function pushFailure(error: unknown, remote: string, branch?: string): PushFailure {
  const details =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : String(error ?? 'Unknown error');
  const rejectedRefs = [...details.matchAll(/! \[(?:remote )?rejected\]\s+(refs\/\S+)/g)];
  const rejectedBranch =
    rejectedRefs.length === 1 && rejectedRefs[0][1].startsWith('refs/heads/')
      ? rejectedRefs[0][1].slice('refs/heads/'.length)
      : undefined;
  const rejectedBranchAndTags =
    rejectedRefs.some((ref) => ref[1].startsWith('refs/heads/')) &&
    rejectedRefs.some((ref) => ref[1].startsWith('refs/tags/'));
  const targetBranch = rejectedRefs.length > 0 ? rejectedBranch : branch;
  const target = targetBranch ? `${remote}/${targetBranch}` : remote;
  const directPushRestricted =
    /cannot push to (?:this |a )?protected branch|not allowed to push (?:code )?to protected branches|changes must be made through a pull request|direct pushes? (?:are |is )?not allowed/i.test(
      details,
    );
  if (directPushRestricted && targetBranch) {
    return {
      kind: 'protected_branch',
      title: `Cannot push directly to ${target}`,
      description:
        'This branch restricts direct pushes. Push your commits to another branch, then create a pull request.',
      details,
    };
  }
  if (
    /GH006:|protected branch (?:hook declined|update failed)|not allowed to force push.*protected branch/i.test(
      details,
    ) &&
    targetBranch
  ) {
    return {
      kind: 'protected_branch',
      title: `Branch protection rejected the push to ${target}`,
      description:
        'This branch is protected. View details for the required checks, permissions, or pull request requirements.',
      details,
    };
  }
  if (
    /GH013:|repository rule violations|push declined due to repository rule violations/i.test(
      details,
    )
  ) {
    return {
      kind: 'repository_rules',
      title: `Repository rules rejected the push to ${target}`,
      description:
        'Review the remote response in View details and address the reported rule violations before pushing again.',
      details,
    };
  }
  if (
    rejectedRefs.length > 0 ||
    /pre-receive hook declined|protected branch hook declined/i.test(details)
  ) {
    return {
      kind: 'server_rejected',
      title: `Server rejected the push to ${target}`,
      description: rejectedBranchAndTags
        ? 'The remote refused the branch and tags. Push with tags sends the current branch and all local tags. Try ordinary Push to send only the branch and isolate the rejection. Review the server response below; if no reason is given, check the repository rules or contact its administrator.'
        : 'The remote refused this update. View details for the server response; if no reason is given, check the repository rules or contact its administrator.',
      details,
    };
  }
  return { kind: 'other', title: 'Push failed', description: details, details };
}
