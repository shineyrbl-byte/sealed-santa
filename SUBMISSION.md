# Sealed Santa — Winter Hacks submission

- **Repo:** https://github.com/shineyrbl-byte/sealed-santa
- **Live:** https://sealed-santa.vercel.app
- **Video:** (YouTube link, under 3 min, Public or Unlisted)

## Writeup (paste-ready)

**The problem**
Every December my hostel friends run a Secret Santa, and by then half of us have gone home to different cities. We draw paper chits over a video call, and it breaks the same way every year. Couples draw each other, so we redraw and everyone sees the chits. The organiser is also a participant, so they know everyone's draw. Someone drops out on the 22nd, and fixing it means telling a third person who they had drawn. And nobody knows what to buy someone in another city for ₹800 that will arrive by the 25th.

**What I built**
Sealed Santa is a Secret Santa where nobody peeks, not even the organiser.
- The organiser lists names, a budget and the date, and marks off-limits pairs (couples, siblings, last year's match).
- Everyone gets a single-use invite. Opening it locks the envelope to that person's device. If anyone opens it first, the real owner sees "already opened", so the seal is tamper-evident.
- The draw respects every rule. If no valid draw exists, it says exactly which group of people is stuck (a Hall's-theorem witness) instead of just failing.
- **Dropouts change one envelope.** The draw is a single gift loop, so when someone drops out, the person who drew them inherits their recipient. One envelope is resealed and everyone else's draw is untouched. The organiser only sees "1 envelope was quietly resealed". If that pairing is off-limits, it falls back to a two-envelope swap. A late RSVP slots into the loop the same way.
- **The Elf** suggests gifts from your recipient's private wishlist, within budget, that can be delivered to their city before the exchange date.

**Where AWS fits**
The Elf is an agent built with **Strands Agents** (the AWS open-source agent SDK, TypeScript) running on **Amazon Bedrock** (Claude Haiku 4.5). It has two tools, `get_my_recipient` and `get_exchange_rules`, and returns structured output validated with a zod schema. Privacy is enforced by design, not by prompt. The tools take no arguments and are bound to the giver's own envelope, so the agent has no way to look up anyone else's draw, however it's asked. A typical reply takes about 5 seconds.

My AWS account is under an organisation policy that blocks Lambda, DynamoDB, Amplify and Cognito, so the AWS part of the stack is Strands + Bedrock. The app is hosted on Vercel with a Turso (libSQL) database.

**How I tested it**
- 6 unit tests on the draw engine: rules respected over 300 random draws, an impossible draw correctly explained, the dropout splice changing exactly 1 envelope over 200 trials, the swap fallback, and a late RSVP.
- An end-to-end browser test of the whole flow on the live site: create, rule, invites, tamper check, draw, reveal, Elf, dropout and late RSVP.

**AI tools used**
Claude Code (Claude Opus 5.5) as a pair programmer. Inside the app, Claude Haiku 4.5 runs on Amazon Bedrock via Strands Agents.

---

## Demo video script (target 2:40)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:15 | Landing page | "Every December my friends run a Secret Santa from different cities, and it breaks every year: couples draw each other, the organiser knows everyone's draw, and one dropout ruins it. This is Sealed Santa: a Secret Santa where nobody peeks, not even the organiser." |
| 0:15–0:35 | Fill the form: name, ₹800, 25 Dec, 6 names → Create | "I list the people, a budget and the date." |
| 0:35–0:55 | Organiser page: add the Aanya ⇄ Kabir rule; point at Copy invite / WhatsApp | "Aanya and Kabir are a couple, so they're off-limits. Each person gets a one-time invite I can send on WhatsApp." |
| 0:55–1:15 | Open Meera's invite in a second window, add Goa + wishlist. Then open the same invite again → "already opened" | "Meera opens hers and writes a private wishlist. The link locks to her phone. If I, the organiser, try to peek, it's already been used, and she'd know." |
| 1:15–1:30 | Organiser: Draw names → "Sealed"; point at the log | "I draw. Look at my log: it never shows who drew whom. I'm a participant too, so I genuinely don't know." |
| 1:30–1:55 | Meera: tap the envelope → reveal → type "they're always cold" → Get ideas → idea cards | "Meera opens her envelope. Then she asks the Elf for ideas that are on the wishlist, under ₹800, and can be delivered to Delhi before Christmas." |
| 1:55–2:15 | VS Code: `lib/elf.js`, highlighting the Strands `Agent`, `BedrockModel` with the model ID, and the two tools | "The Elf is a Strands Agents agent on Amazon Bedrock. Its tools take no arguments and only ever see your own recipient, so it can't leak anyone else's draw, however it's prompted." |
| 2:15–2:35 | Organiser: Drop out on the person Meera drew → log "1 envelope was quietly resealed; the other 4 draws are untouched". Meera's page → "resealed" banner, new name | "Now the hard part. Kabir drops out. Only the person who drew Kabir gets a new envelope. The other four draws don't move, and nobody learns anything. Late joiners work the same way." |
| 2:35–2:45 | Landing page + URL | "Sealed Santa, live at sealed-santa.vercel.app. Built with Strands Agents and Amazon Bedrock for Winter Hacks." |

**Recording tips:** use two browser windows (organiser on the left, Meera on the right). Run the Elf once before recording so you know it's warm. Keep it under 3:00.

## YouTube

**Title:** Sealed Santa — Secret Santa where nobody peeks (Strands Agents + Amazon Bedrock) | Winter Hacks

**Description:**
Sealed Santa runs a Secret Santa for friends in different cities. The draw respects off-limits pairs, it stays sealed even from the organiser, a dropout changes only one envelope, and a gift Elf (Strands Agents on Amazon Bedrock) suggests wishlist gifts within budget that can be delivered to your recipient's city.
Live: https://sealed-santa.vercel.app
Code: https://github.com/shineyrbl-byte/sealed-santa
Built for WeMakeDevs Winter Hacks 2026.

## Form answers

See the conversation copy; summary of key points kept here for reference:
- AWS open source: Strands Agents TypeScript SDK — `tool()` + zod tools (`get_my_recipient`, `get_exchange_rules`, argument-free and bound to the giver's envelope), `structuredOutputSchema` for validated gift cards.
- AWS services: Amazon Bedrock — Claude Haiku 4.5 via `us.anthropic.claude-haiku-4-5-20251001-v1:0`, us-east-1, ~5 s per turn, 12 requests/person cap.
- Org SCP denies Lambda, DynamoDB, Amplify, Cognito, SNS, EC2 on this account; app hosted on Vercel + Turso.
- Feedback (dislikes): opaque SCP denies; confusing inference-profile IDs; long-lived keys needed on non-AWS hosts + AWS_REGION clash; CLI v1 deprecation noise.
- Feedback (likes): Strands zod tools + structured output with retries; Haiku 4.5 on Bedrock latency/cost; zero-config credential pickup.
- Extra video line for architecture + learning at 2:15.
