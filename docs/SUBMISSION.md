# Submission checklist (from the official rules page, read 19 Dec 2026)

Source: https://codegeist2026.devpost.com/rules and the main page. Deadline: 22 Dec 2026 12:00 PT = 23 Dec 02:00 Asia/Dhaka.
Internal target: 22 Dec 18:00 Dhaka. Rules can change, so re-read both pages on 22 Dec.

## Required by the rules (Stage 1 is pass/fail)
- [ ] Forge app that integrates at least one Atlassian product (we use Jira Service Management and Rovo), one Category chosen (Apps for Business Teams).
- [ ] Demo video under 5 minutes, public on YouTube, showing the app running. Voiceover. No third-party trademarks or copyrighted music.
- [ ] **Installation link for judges and full setup instructions** (see below, this needs production deploy and sharing).
- [ ] Text description of features and functionality (`docs/DEVPOST.md`).
- [ ] Explanation of how the project meets the main technology requirement (Forge, `docs/DEVPOST.md` last section).
- [ ] Category and Bonus Prize selections with their write-ups.
- [ ] English materials.

## Installation link (do after the spike passes)
1. `forge deploy -e production` (the link does not work until the app is in production).
2. `forge install -e production` on your own demo site to test it.
3. Developer console > your app > Distribution > Distribution controls > Edit > set to Sharing, fill the fields it asks for (such as a privacy policy URL).
4. Same page, Installation link section: "Install this app onto" Jira, copy the link.
5. Open the link in a private window with a second account if you have one, and confirm the consent screen appears.
6. Put the link in the Devpost form and in `docs/DEVPOST.md` "Instructions for judges".
Source: https://developer.atlassian.com/platform/forge/distribute-your-apps/

## Prizes we can aim for
- Grand prize in Apps for Business Teams ($15,000 / $8,000 / $5,000).
- Bonus $1,500 each: **Best Agents** (uses `rovo:agent`, `rovo:skill`/`action`) and **Best app with Atlassian MCP** (uses `rovo:mcp`). A submission can win one Grand and one Bonus, so choose the bonus whose write-up and video scene are strongest. Do not claim a bonus whose module was not shown working in the video.
- Best Marketplace published app needs a listing link or a review ticket, so skip it.
- Forge LLMs are optional and carry no credits. DeskSafe uses none, which is by design.

## Judging criteria (20% each)
Technological Implementation, Design, Potential Impact, Innovation, Presentation. The judges are not named on the page.
Past winners' shared traits (Atlassian's own post about Codegeist 2025 examples): solve a real pain, keep one focus, make the app intuitive.
