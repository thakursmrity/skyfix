# Skyfix

An AI agent that rescues travellers from cancelled flights. Paste the airline email and the agent finds what is affected, proposes rebooking options with carbon labels, drafts the compensation claim, and sets a follow-up reminder. Nothing happens until the traveller approves each step.

Built by team Mission Automatable for the Agent Stack 48 hackathon.

## How it works

1. The email goes to `/api/agent`.
2. Claude runs a tool loop (max 8 turns): `get_itinerary`, `check_knock_on`, `search_alternatives`, `carbon_compare`, `calculate_compensation`, then `submit_plan`.
3. The page shows each proposed action as a card with Approve or Skip, plus an approval log.

Flight data, emissions and compensation rules are mock files in `/data` so the demo is reproducible. Emissions values and compensation amounts are illustrative; verify against official sources before real use.

## Run locally

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000, click Load demo email, then Rescue my trip.

## Roadmap

- Gmail connect with a filtered, read-only search for airline disruption emails
- Supabase approval log
- Live flight and carbon APIs
