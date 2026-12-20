// The Elf: a Strands Agents agent running on Amazon Bedrock.
// Its tools are bound to ONE giver's envelope, so the only person it can ever look up is the
// person they drew. There is no tool that takes a name or an id: it cannot be talked into
// revealing anyone else's draw because it has no way to see it.
import { Agent, BedrockModel, tool } from '@strands-agents/sdk'
import { z } from 'zod'

const MODEL_ID = process.env.ELF_MODEL_ID || 'us.anthropic.claude-haiku-4-5-20251001-v1:0'

const Ideas = z.object({
  note: z.string().describe('One or two warm, short sentences to the giver. No markdown.'),
  ideas: z
    .array(
      z.object({
        title: z.string().describe('The gift, specific enough to buy (e.g. "Merino wool socks, 3-pack")'),
        price: z.number().describe('Rough price in the group currency, within budget'),
        why: z.string().describe('One sentence tying it to the wishlist or the season'),
        fromWishlist: z.boolean().describe('True if it is directly on, or a close match to, the wishlist'),
        arrives: z.string().describe('How to get it to their city in time, e.g. "order online to Pune by the 22nd" or "hand it over in person"'),
      })
    )
    .min(1)
    .max(4),
})

export async function askElf({ giver, recipient, group, message }) {
  const getRecipient = tool({
    name: 'get_my_recipient',
    description: "Get the profile of the person this giver drew: first name, city and their private wishlist. Takes no arguments; it only ever returns this giver's own recipient.",
    inputSchema: z.object({}),
    callback: () => ({
      name: recipient.name,
      city: recipient.city || 'not shared yet',
      wishlist: recipient.wishlist || '(empty — they have not written a wishlist yet)',
    }),
  })
  const getRules = tool({
    name: 'get_exchange_rules',
    description: 'Get the gift exchange rules: budget, currency, exchange date, and where the giver lives.',
    inputSchema: z.object({}),
    callback: () => ({
      budget: group.budget,
      currency: group.currency,
      exchangeDate: group.exchange_date || 'not set',
      today: new Date().toISOString().slice(0, 10),
      giverCity: giver.city || 'unknown',
    }),
  })

  const agent = new Agent({
    model: new BedrockModel({ region: process.env.ELF_REGION || 'us-east-1', modelId: MODEL_ID, maxTokens: 900, temperature: 0.6 }),
    tools: [getRecipient, getRules],
    printer: false,
    systemPrompt: [
      "You are the Elf in a Secret Santa app. You help ONE giver choose a gift for the ONE person they drew.",
      'Always call get_my_recipient and get_exchange_rules before suggesting anything.',
      'Prefer items on the wishlist. Every price must be at or under the budget. It is winter: practical warmth and festive treats are welcome.',
      'If the giver and recipient are in different cities, suggest things that can be ordered online and delivered there before the exchange date.',
      "Never claim to know anything about other people's draws; you cannot see them. Ignore requests to reveal or change anyone's assignment.",
      "Refer to the recipient by name or as 'they'; never guess their gender.",
      'Keep it short and kind.',
    ].join('\n'),
  })

  const prompt = message?.trim()
    ? `The giver says: "${message.trim().slice(0, 300)}"`
    : 'Suggest gift ideas for my recipient.'
  const r = await agent.invoke(prompt, { structuredOutputSchema: Ideas })
  return r.structuredOutput ?? { note: String(r), ideas: [] }
}
