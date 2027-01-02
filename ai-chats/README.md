# How AI was used

This is a short guide to the chats in this folder. The full Antigravity log is about 13,000 lines, so start here.

| Tool | Used for | Record |
|---|---|---|
| Google Antigravity | Building the pipeline, API, app and PDF, over 38 prompts | [antigravity-chat.md](antigravity-chat.md) |
| ChatGPT | How to export the chats | [chatgpt-chat.md](chatgpt-chat.md) |
| Claude | Scoring the project against the brief, then the final round of changes | [claude-chat.md](claude-chat.md) |

The reviews on 1 January were done with Claude. Earlier prompts, from 31 December, also mention an "independent review"; those are not recorded in this folder.

No AI runs in the product. Every figure comes from tested rules.

## How the work was steered

- **One milestone at a time.** Each prompt set the scope, what must not change, and a stop for approval.
- **Checking was kept apart from fixing.** Turn 14 told the agent to test the whole system and banned it from changing anything. Fixes needed separate approval (Turn 18).
- **Approved data was locked.** Later prompts asked for file hashes to prove that interface work had not changed a figure.

## Moments that changed the result

| Turn | What the AI had done | What was asked for instead |
|---|---|---|
| [4](antigravity-chat.md#turn-4) | Called a move from zero profit to a loss a "profit to loss" change | Six exact cases, including zero, with tests |
| [6](antigravity-chat.md#turn-6) | Could count a change of revenue direction across a missing year | Compare neighbouring years only; never bridge a gap |
| [8](antigravity-chat.md#turn-8) | Labelled the FY 2023-24 figures as contradicting evidence | A separate "needs checking" label. An odd unit is a doubt, not a contradiction |
| [16](antigravity-chat.md#turn-16) | Its test script returned empty values that looked like API faults | Investigate before fixing. The script was wrong and the API was right, so no code changed |
| [21](antigravity-chat.md#turn-21)–[22](antigravity-chat.md#turn-22) | Passed its own address check for the API | Try disguised paths such as `/%2e%2e`. Several got through, and the check was rewritten |
| [28](antigravity-chat.md#turn-28) | The PDF checked only that there were ten sections | Check which sections, and their order |
| [30](antigravity-chat.md#turn-30) | The page showed revenue growth of +12,521% | Show "not reliably comparable" and say why |
| [35](antigravity-chat.md#turn-35) | The page showed risk as 45/100 | Remove the number. It looked like a credit score |

## The final round, with Claude

Claude reviewed the app against the assignment's criteria several times on 1 January 2027. Turns 30, 34 and 35 act on that feedback. On 2 January it was asked to raise the score, and it wrote these changes:

- a shorter Overview that leads with what to check, and the possible crores reading of FY 2023-24
- charts with round axes that fit a phone without scrolling
- the bundled copy that keeps the app working while the API is asleep
- filing links, a "page not found" page, and phone filters
- automated checks on GitHub, [docs/architecture.md](../docs/architecture.md), the project README and this page

A new test caught one of its mistakes: the chart axis failed when every value was zero.
