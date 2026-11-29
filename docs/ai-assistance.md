# How AI is used in PWF

Parts of PWF are built with AI assistance, in the way often called *vibe coding*:
the maintainer describes goals, tries results, and corrects course, and an AI
model writes much of the implementation.

## What this means here

- From the 0.1.0-alpha.7 work on, substantial parts of code, styles, tests, and
  documentation were written with **Anthropic's Claude** (through Claude Code).
- Commits created that way carry a `Co-Authored-By: Claude …` line. That is why
  Claude may appear among the repository's contributors.
- Older commits carry no such line. That is not a statement about how they were
  written.
- The maintainer sets the direction and decides what is published.

## What to expect from the quality

AI-written does not mean verified. What counts is what was checked:

- automated tests (`npm run check`);
- browser checks during development, so far only in a Chromium-based browser.
  Firefox, Safari, and real phones are not tested yet;
- for the native calculator, an
  [informal comparison](../pwf-x/apps/calculator.exe/COMPARISON.md) with the
  Windows 10 calculator, operated by the AI on one computer while the maintainer
  watched. It found faults that the automated tests had missed;
- no independent code or security review is claimed.

Review PWF as you would any early dependency before you rely on it. Reports of
mistakes are welcome.

The same rules apply to every contribution, however it was written: the
[contributor rules](../AGENTS.md), licenses recorded in
`licenses/inventory.json`, and no private data.

## About the developer's role

The maintainer's view is that AI coding does not make developers unnecessary, but
changes what they do. This is a view, not a proven fact. One study supports the
second half: Annie Vella and Kelly Blincoe,
[The Impact of AI Coding Assistants on Software Engineering: A Longitudinal Study](https://arxiv.org/abs/2605.23135)
(2026), report that work shifted from writing toward verification, and propose
the term *supervisory engineering* for directing, evaluating, and correcting AI
output. They also report that developer experience eroded while perceived
productivity stayed positive. Their abstract makes **no claim about jobs or
employment**.
