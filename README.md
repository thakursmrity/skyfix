# Skyfix

An AI agent that rescues travellers from cancelled flights. Connect Gmail (or paste the email) and the agent finds what is affected, proposes rebooking options with carbon labels, drafts the compensation claim, and sets a follow-up reminder. Nothing happens until the traveller approves each step.

Built by team Mission Automatable for the Agent Stack 48 hackathon.

## Try it in one minute (no sign in)

1. Open https://skyfix-agent.vercel.app/
2. Press **BA713, Zurich to London** (or the Delhi to London sample), then **Check this flight**.
3. Pick how to travel, read the emails, press **Send in demo mode**, and add the reminder to your calendar.

Gmail import and real sending work only for Google accounts added as test users.

## How it works

1. The traveller pastes the airline notice, or imports it from Gmail after connecting.
2. A small Claude model reads the notice. Code then checks connections, routes, carbon and compensation. A second Claude call writes the summary and the claim letter.
3. The traveller sees each email before it goes, can edit it, and approves it. Reminders go to Google Calendar or an .ics file.

The mobile app shown on screen is a preview, not a released app. Flight data, emissions factors and compensation rules in `/data` are illustrative; verify against official sources before real use.

## Run locally

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and click Connect Gmail. Gmail needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (see below). Without them, use one of the samples on the home screen.

## Gmail setup

1. In Google Cloud Console, create a project and enable the Gmail API.
2. Configure the OAuth consent screen in Testing mode and add your Google accounts as test users.
3. Create an OAuth client of type Web application. Add the redirect URI `http://localhost:3000/api/auth/google/callback` and your deployed URL plus `/api/auth/google/callback`.
4. Put the client id and secret in `.env.local` and in your hosting environment settings.

Alerts: while Gmail is connected and the tab is open, Skyfix checks every 30 seconds for new cancellation emails (subject rules only, no model tokens) and shows a notification.

Sending: after you approve, Skyfix emails the request to a demo airline inbox (DEMO_AIRLINE_EMAIL, or your own address with +skyfix-airline). It never contacts a real airline.

Privacy: read and send scopes, a narrow search, the user confirms the match, the token lives in a short-lived httpOnly cookie, nothing is stored, and Disconnect revokes access.

## WhatsApp setup (Twilio sandbox)

1. In Twilio, open Messaging, Try it out, Send a WhatsApp message, and note the sandbox number and join code.
2. Set the sandbox webhook "When a message comes in" to `https://YOUR_DOMAIN/api/whatsapp` with method POST.
3. Set `TWILIO_AUTH_TOKEN`, `NEXT_PUBLIC_WHATSAPP_NUMBER` (digits only) and `NEXT_PUBLIC_WHATSAPP_JOIN_CODE` in your hosting environment, then redeploy.
4. Forward an airline message to the sandbox number. Skyfix replies with a link that opens the rescue plan with that message loaded.

The webhook replies instantly with a link because Twilio waits only about 15 seconds. The agent runs in the web app.

## Roadmap

- Supabase approval log
- Live flight and carbon APIs

## Use Skyfix from your own agent (MCP)

Endpoint: `https://YOUR_DOMAIN/api/mcp` (Streamable HTTP, no key needed).

Tools: `routes_with_carbon`, `check_compensation`, `draft_claim_letter`. They are calculations and templates, not live airline data, and they call no model.

Claude Code: `claude mcp add --transport http skyfix https://YOUR_DOMAIN/api/mcp`
