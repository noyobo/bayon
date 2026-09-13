# Diff Expand splices file text, not a new git Diff

Expand and Show whole file grow Hunks from the file's text in memory (GitHub Desktop's model: about 20 lines per click, short gaps merge). They do not re-run git with a larger `context_lines`. Binary and oversized files have no text to splice, so both actions are unavailable. The original Hunks stay around so Show whole file can turn off.
