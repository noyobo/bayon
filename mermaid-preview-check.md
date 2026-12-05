# Mermaid preview check

Open this file in Rendered mode. In Settings → File Types → Mermaid diagram style, try Follow diagram, Neo, Classic, and Hand-drawn. The first two charts use custom node colors. Switch Bayon between Light and Dark to see the theme palette in the third chart.

## 1. Markdown preview and fallback

```mermaid
flowchart LR
  accTitle: Markdown preview and fallback
  Open([Open Markdown]):::entry --> Choose{View mode}:::decision
  Choose -->|Source| Text[Show original Markdown]:::plain
  Choose -->|Rendered| Parse[Parse Mermaid fence]:::step
  Parse --> Valid{Syntax valid?}:::decision
  Valid -->|Yes| Diagram([Show diagram]):::success
  Valid -.->|No| Fallback[Show error and block source]:::warning

  classDef entry fill:#e0e7ff,stroke:#6366f1,color:#312e81,stroke-width:2px
  classDef step fill:#dbeafe,stroke:#3b82f6,color:#1e3a8a
  classDef decision fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:2px
  classDef plain fill:#e2e8f0,stroke:#64748b,color:#1e293b
  classDef success fill:#d1fae5,stroke:#059669,color:#064e3b,stroke-width:2px
  classDef warning fill:#ffe4e6,stroke:#e11d48,color:#881337
```

## 2. Pull request to release

```mermaid
flowchart TB
  accTitle: Pull request to release, grouped by team

  subgraph Author[Author]
    Draft([Open pull request]):::entry --> Push[Push changes]:::step
  end

  subgraph CI[Automation]
    Build[Build package]:::step --> Checks{Checks pass?}:::decision
  end

  subgraph Review[Review and release]
    Inspect[Review changes]:::step --> Approve{Approved?}:::decision
    Approve -->|Yes| Merge[Merge pull request]:::step
    Merge --> Publish([Publish release]):::success
  end

  Push --> Build
  Checks -->|Yes| Inspect
  Checks -.->|Fix failure| Push
  Approve -.->|Revise| Push

  classDef entry fill:#e0e7ff,stroke:#6366f1,color:#312e81
  classDef step fill:#dbeafe,stroke:#3b82f6,color:#1e3a8a
  classDef decision fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef success fill:#d1fae5,stroke:#059669,color:#064e3b
  style Author fill:#f5f3ff,stroke:#a78bfa,color:#4c1d95
  style CI fill:#eff6ff,stroke:#60a5fa,color:#1e3a8a
  style Review fill:#ecfdf5,stroke:#34d399,color:#064e3b
```

## 3. Parallel checks and retry

This diagram requests Hand-drawn when the preference is Follow diagram. Choosing another style in Settings overrides that request.

```mermaid
---
config:
  look: handDrawn
---
flowchart LR
  accTitle: Parallel checks and retry
  Start([Build ready]):::entry --> Split{Run checks}:::decision
  Split --> Unit[Unit checks]:::check
  Split --> UI[UI checks]:::check
  Split --> Package[Package checks]:::check
  Unit --> Gate{All passed?}:::decision
  UI --> Gate
  Package --> Gate
  Gate -->|Yes| Ship([Ship build]):::success
  Gate -.->|No| Fix[Fix and rebuild]:::retry
  Fix -.-> Start

  classDef entry stroke:#818cf8,stroke-width:2px
  classDef decision stroke:#d97706,stroke-width:2px
  classDef check stroke:#0891b2,stroke-width:2px
  classDef success stroke:#059669,stroke-width:2px
  classDef retry stroke:#e11d48,stroke-width:2px
```

## Invalid syntax

This block has an unclosed node label. Rendered mode should show an error and keep the block's source visible.

```mermaid
flowchart LR
  Open[Open Markdown] --> Broken[Unclosed label
```

In Source mode, all four fenced blocks should appear as written.
