# Sealed Santa 🎁

**Secret Santa where nobody peeks, not even the organiser.** For friends scattered across cities this winter: set a budget, keep couples apart, send everyone a private envelope, and when someone drops out the night before, *one* envelope quietly changes and nobody else learns a thing.

**Live:** https://sealed-santa.vercel.app · **Demo video:** https://youtube.com/shorts/YN1lGZbtRs0 · Built for **WeMakeDevs Winter Hacks** (Dec 17–20, 2026) with **Strands Agents** (AWS open source) on **Amazon Bedrock**.

## Who it's for

Priya organises her hostel wing's gift exchange. Half the wing has gone home for winter break, so everyone lives in a different city. Today she runs it on a WhatsApp group and a paper-chit draw over video call, and it breaks the same way every year:

- Couples draw each other, so she redraws, and now everyone has seen half the chits.
- She *is* a participant, but she organises it, so she knows everyone's draw.
- Kabir drops out on the 22nd, and fixing it means telling someone who Kabir had drawn.
- Nobody knows what to buy someone in another city for ₹800 that will arrive by the 25th.

## What it does

| | |
|---|---|
| **Constrained draw** | Off-limits pairs (either way, or one way like "not last year's match"). The draw prefers a single gift loop A→B→C→…→A. If no valid draw exists, it says exactly why, using a Hall's-theorem witness: *"Aanya, Kabir and Meera can only give to Rohan and Zoya between them."* |
| **Sealed from everyone** | The organiser API never returns assignments. Invite links are single-use: opening one mints a secret only that browser holds. If the organiser opens someone's invite first, the real person sees "already opened", so the seal is tamper-evident. |
| **Dropout with one change** | The person who drew the dropout inherits the dropout's recipient (a splice in the loop). One envelope changes and everyone else's draw is untouched. If that pair is off-limits, it tries a two-envelope swap, and redraws everyone only as a last resort. The organiser sees only "1 envelope was quietly resealed". |
| **Late RSVP with one change** | The newcomer is inserted into the loop: g→new→r. Only g's envelope changes. |
| **The Elf** (Strands Agents + Bedrock) | Gift ideas from the recipient's private wishlist, within budget, deliverable to their city before the exchange date, returned as structured output. Its tools take no arguments and are bound to *your* envelope, so the agent cannot look up anyone else's draw however it is prompted. |

## Where AWS fits

```
Browser ──► Vercel functions (api/*.js)
              ├─ lib/draw.js       draw / splice / swap / insert (pure, unit-tested)
              ├─ Turso (libSQL)    groups, people, sealed assignments
              └─ lib/elf.js ──► Strands Agents (TypeScript SDK, open source by AWS)
                                   └─► Amazon Bedrock · Claude Haiku 4.5 (us-east-1)
                                        tools: get_my_recipient, get_exchange_rules
                                        structured output: zod schema of gift ideas
```

- **Strands Agents** (`@strands-agents/sdk`) runs the agent loop, tool calls and structured output.
- **Amazon Bedrock** hosts the model (`us.anthropic.claude-haiku-4-5-20251001-v1:0`). A typical Elf reply takes about 5 s.
- Why not Lambda or DynamoDB: my AWS account sits under an organisation policy that blocks Lambda, DynamoDB, Amplify and Cognito. Bedrock is allowed, so the AWS part is Strands + Bedrock, and the app runs on Vercel + Turso.

## Run it

```bash
npm install
npm test            # 6 solver tests: constraints, impossibility witness, splice, swap, late RSVP
npm run dev         # http://localhost:3000 (uses a local SQLite file; AWS credentials needed for the Elf)
npm run e2e         # drives the whole flow in Chrome and saves screenshots to video/shots
```

Environment for deploy: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (an IAM user that can invoke Bedrock).

## Tools used

Built during the event window with **Claude Code** (Claude Opus 5.5) as an AI pair programmer. Open-source libraries: Strands Agents SDK (Apache-2.0), @libsql/client, zod, playwright-core (tests only). Fonts: Fraunces and Instrument Sans (Google Fonts, OFL).

## License

MIT
