---
name: angkorgit-issue
description: >-
  Bayon upstream discussion issues: English four-section body on
  cheat2001/angkorgit via `gh` (already logged in). Use when the user says
  上游 issue, file upstream, 给上游提 issue, 向上游提问, ask the maintainer, or
  wants an issue on cheat2001/angkorgit.
---

# Bayon issue

Upstream is always `cheat2001/angkorgit` (`--repo cheat2001/angkorgit`). `noyobo/angkorgit` is still the GitHub fork. This repo is the renamed product (`noyobo/bayon`). The fork checkout path is `UPSTREAM_CHECKOUT` in `.env.local` — not this repo's `upstream-main`.

On **this** fork (`noyobo/bayon`), tracker issues that should eventually sync or be filed upstream carry the **`upstream`** label (see `angkorgit-workflow`). Intentional fork-only work uses **`fork`**. This skill only files the **upstream** discussion.

A patch in the checkout is not this skill. Follow `angkorgit-workflow` → Upstream checkout. The PR says `Follows #N`. Do not `Fixes` / `Closes` a discussion issue.

The this-repo record (if any) still follows `no-upstream-links`: no foreign URLs in `noyobo/bayon` issues / PRs / comments.

File a **discussion**, not a feature demand. We already did the homework.
The owner should be able to reply with a direction, not decode our fork.

**English only.** Title and body. (This-repo issues on noyobo/bayon are also English — that is `angkorgit-workflow`, not this skill.)

Draft in chat first. Create the issue only after the user says go.

`gh` is already authenticated. Do not run `gh auth login`. Do not use the GitHub MCP / browser to file.

## Before writing

1. Search that repo. Duplicate → comment on the existing issue, do not open a second one.

```bash
gh issue list --repo cheat2001/angkorgit --state all --search "KEYWORDS"
gh search issues --repo cheat2001/angkorgit KEYWORDS
```

2. Read their issue templates and CONTRIBUTING if present (`gh api repos/cheat2001/angkorgit/contents/.github/ISSUE_TEMPLATE`). Match labels / template fields if they exist; still keep the four sections below. Their `bug_report.yml` form has no field for options / verification / questions — do **not** collapse into it. Keep the four sections, but front-load the form's required facts (**version, OS, error text, repro**) as scannable lines at the top of section 1 so a maintainer used to the form is not missing them. Form fields are not enforced by `gh issue create --body`.
3. Confirm we actually **tried** something. "We thought about X" is not a verification.

## Body (required order)

English headings. Do not add a fifth "please implement" section.

### 1. The problem we hit

What broke, in **their** product's terms — not our fork's story.

- Symptom (one or two sentences)
- Environment: OS, runtime, their version, our embedding (e.g. Chromium vs WKWebView)
- Minimal repro or a link to a fixture. Numbers over adjectives (`5000 × 7.3px` ≈ 36k CSS px, not "very wide")
- What we already know it is **not** (so they do not re-debug our stack)

Cut our fork name, internal issue numbers, and ADRs unless a link actually helps them reproduce.

### 2. Options we considered

List the options **we** considered, including the ones we rejected.

For each option, one line: what it is, why it might work, the cost (API change, wrap semantics, extra dependency, paint vs measure).

Do not present one option as the answer. The owner owns the design.

### 3. What we verified works

Only what we **ran**.

- What we shipped or prototyped
- Where it passed (browser / Tauri / their test app)
- What still fails or what we deliberately did not take (and why)
- If we chose not to depend on their approach, say that plainly — we are asking for a second opinion, not a blessing of our patch

No "should work" items.

### 4. Questions for the maintainer

Two to four **real questions**. Each question is something only they can answer: intended API, wrap semantics, known dead ends, whether our approach fights the library.

Ask. Do not close with "we will send a PR unless you object" unless the user asked to offer a PR.

## Tone

- Peer to maintainer. Short. No stack dump, no "love the project", no urgency.
- Title: the constraint or the question, not "Feature request: …".
  - Good: `WKWebView janks on unwrapped 5k-char diff lines after Show Diff`
  - Bad: `Please add large-diff virtualization for our client`
- If a template forces `Bug` / `Feature`, pick the closer one and still use the four sections in the body.

## How to file

After the user approves the draft:

```bash
gh issue create --repo cheat2001/angkorgit --title "..." --body "$(cat <<'EOF'
## The problem we hit

...

## Options we considered

...

## What we verified works

...

## Questions for the maintainer

...
EOF
)"
```

Return the issue URL. Do not subscribe, label-spam, or @mention unless the user names a person.

## Do not

- Open an issue that is only "please add X for us"
- File before searching
- Paste our internal changelog / ADR as the body
- Claim a fix is verified if we only reasoned about it
- Skip section 4 — an upstream issue without a question is a drive-by
- Target any repo other than `cheat2001/angkorgit`
- Use anything other than `gh` to create the issue
