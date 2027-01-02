# Claude chats: review and final round

> **Record type:** a shortened record of two Claude chats, not a full export. Requests are quoted or lightly trimmed. Claude's replies and tool output are summarised.

A classmate ran the first chat to get CorpFile reviewed against the assignment's criteria and passed the feedback to Sreehitha. The second chat made the final round of changes. All marks are Claude's estimates.

## Chat 1: review, 1 January 2027

### Request

> How we assess the project. AI steering 35 points, system architecture 20, functionality 20, presentation 15 and design 10. [...] So I need to use the similar criteria directly, so that you can give us some realistic feedback which I can share with her.

### First review: about 60/100

Claude ran the tests and the app, and took screenshots at laptop and phone sizes. Main points:

1. The live link opened a Vercel login page, and the public link could not load its data.
2. Internal terms such as "M3", "CF-011" and "Live M5 API" were on the pages.
3. Revenue growth of +12,521% looked like a mistake.
4. All six risk areas showed exactly 45.
5. Searching a director's name gave an error, and lowercase IDs found nothing.
6. Chart labels were too small on a phone, and the filings table was cut off.
7. Directors, shareholders and loans were barely shown.
8. There was no record of how AI was used.

**What followed:** the live link was fixed. [Turn 30](antigravity-chat.md#turn-30) of the Antigravity log covers points 2 to 7.

### Second review: about 68/100

1. No AI workflow page yet.
2. Automatic word swaps had left broken sentences on the Overview.
3. The PDF still had the old wording.
4. The risk bars were all the same length, with a total of 45.
5. Risk cards were cut off mid-word.
6. A 2,000-character search showed an error.
7. Smaller items: the System Health menu entry, minus signs, and the README.

**What followed:** [Turn 34](antigravity-chat.md#turn-34) works through the remaining issues, and [Turn 35](antigravity-chat.md#turn-35) removes the 45/100 score.

### Third review: about 77/100

Claude read all 38 Antigravity prompts. What was left: the old link in the README, a short guide to the chats, missing chats, unclear subtitles on the Risk page, and "Moderate" repeated on the Overview.

## Chat 2: final changes, 2 January 2027

### Requests

> i have been working on this project and the assessment score is 77. i want the score to improve to more than 90. refer to the conversation "CorpFile project evalution" and improve the score

> [...] go ahead with the commit and you can merge them together. vercel link is corp-file.vercel.app so change it

### What Claude did

Claude chose and wrote these changes from the third review and its own look at the app:

- rebuilt the Overview around what to check first
- added the check that suggests FY 2023-24 may be in crores, without changing the filed figure
- redrew the charts with round axes and a phone layout, and removed repeated cards and charts
- made the app work from a bundled copy when the API is asleep
- added filing links, a "page not found" page and phone filters
- added 30 tests, automated checks on GitHub, the architecture notes, the README and the guide to these chats

### Mistakes along the way

- The new chart axis failed when every value was zero. A new test caught it.
- The report's risk section still showed internal names such as `revenue_stability`. Claude saw this in a screenshot and fixed it.
- Claude overwrote an edit made to `README.md` while it was working, and reported it.

Claude estimated the result at about 88/100.
