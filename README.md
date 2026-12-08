# Messenger Bot with Groq

Facebook Messenger bot powered by Groq's fast LLM inference, with automatic model fallback and group-chat support.

## Features

- 🤖 **Conversational AI** via Groq (streaming responses) with an automatic model fallback chain
- 💾 **Persistent memory** with SQLite (per-thread conversation history, works in both 1:1 and group chats)
- ⚡ **Fast responses** — Groq's LPU inference
- 🔒 **Secure** — webhook signature verification
- 🐳 **Docker-ready** — one-click deploy on Render
- 📝 **Commands**: `/clear`, `/help`

## Quick Start

### 1. Prerequisites

- Node.js 20+
- [Meta Developer Account](https://developers.facebook.com/)
- [Groq API Key](https://console.groq.com/keys)

### 2. Local Development

```bash
# Clone & install
cd messengerBot
npm install

# Configure environment
cp .env.example .env
# Edit .env with your credentials

# Run dev server (auto-reload)
npm run dev
```

### 3. Expose Local Webhook (for testing)

```bash
# Option A: Cloudflare Tunnel (recommended)
cloudflared tunnel --url http://localhost:3000

# Option B: ngrok
ngrok http 3000
```

Copy the HTTPS URL (e.g., `https://abc123.trycloudflare.com`) and set as webhook in Meta Developer Console.

### 4. Meta App Setup

1. Create app at [developers.facebook.com](https://developers.facebook.com/apps/)
2. Add **Messenger** product
3. Generate **Page Access Token** for your page
4. Set **Webhook URL**: `https://your-domain.com/webhook`
5. Set **Verify Token**: matches `VERIFY_TOKEN` in `.env`
6. Subscribe to `messages` and `messaging_postbacks` fields
7. Enable **Standard Access** for `pages_messaging` permission

## Deploy to Render (Free Tier)

The repo includes a `render.yaml` Blueprint, so Render can set everything up automatically.

```bash
# Push to GitHub first
git add .
git commit -m "deploy"
git push origin master
```

1. Go to [render.com](https://render.com) → **New + → Blueprint**
2. Connect the repo — Render reads `render.yaml`
3. When prompted, paste the secret env vars (below)
4. Deploy → you get `https://your-app.onrender.com`

> ⚠️ The free instance **sleeps after ~15 min of inactivity** (first message after idle has a cold start) and the disk is **ephemeral**, so SQLite history resets on redeploy/sleep. Add a free [UptimeRobot](https://uptimerobot.com) monitor on `/health` every 10 min to keep it warm.

### Environment Variables

| Variable | Required | Source |
|----------|----------|--------|
| `VERIFY_TOKEN` | ✅ | Your random string |
| `PAGE_ACCESS_TOKEN` | ✅ | Meta App → Messenger → Settings |
| `APP_SECRET` | ✅ | Meta App → Settings → Basic |
| `GROQ_API_KEY` | ✅ | [console.groq.com/keys](https://console.groq.com/keys) |
| `GROQ_MODELS` | optional | Comma-separated fallback chain, e.g. `openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b` |
| `SYSTEM_PROMPT` | optional | Bot personality |
| `MAX_HISTORY` | optional | `20` messages to remember |
| `PAGE_ID` | optional | Your Facebook Page ID — enables replying inside group chats |

`PORT` is injected by Render automatically.

### Post-Deploy

1. Copy your Render URL: `https://your-app.onrender.com`
2. Meta Console → Webhook URL: `https://your-app.onrender.com/webhook`
3. Verify token must equal `VERIFY_TOKEN`
4. Subscribe to `messages` and `messaging_postbacks`
5. Test by messaging your page and hitting `/health`

## Project Structure

```
messengerBot/
├── src/
│   ├── index.ts      # Express server, webhook handlers
│   ├── messenger.ts  # Messenger Send API client
│   ├── groq.ts       # Groq Chat Completions (streaming + model fallback)
│   ├── db.ts         # SQLite conversation history
│   └── types.ts      # TypeScript interfaces
├── data/             # SQLite database (auto-created, gitignored)
├── Dockerfile        # Multi-stage build
├── render.yaml       # Render Blueprint (one-click deploy)
├── package.json
├── tsconfig.json
├── .env.example
└── LICENSE
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot reload |
| `npm run build` | Compile TypeScript |
| `npm start` | Run production build |
| `npm run db:init` | Initialize database manually |

## How It Works

```
User / Group Message
    ↓
POST /webhook (Meta)
    ↓
Verify signature (APP_SECRET)
    ↓
Extract threadId (recipient) + text
    ↓
Send typing_on
    ↓
Fetch last N messages from SQLite (per thread)
    ↓
Call Groq (system prompt + history), falling back across models on 429/5xx
    ↓
Stream response chunks → sendText
    ↓
Save user + assistant messages to SQLite
    ↓
Send typing_off
```

## Free Tier Limits

| Platform | Limits |
|----------|--------|
| **Render Free** | 1 web service (512MB, 0.1 vCPU), sleeps after ~15 min idle, ephemeral disk |
| **Groq Free** | ~1,000 req/day, 30 RPM — `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` |
| **Meta** | Unlimited for approved apps; dev mode: 5 test users |

## Troubleshooting

**Webhook verification fails**
- Check `VERIFY_TOKEN` matches exactly in Meta Console and `.env`
- Ensure HTTPS URL is accessible (no localhost)

**Messages not received**
- Check Meta App → Messenger → Webhooks subscribed to `messages`
- Page must be subscribed to app in Messenger Settings

**Groq errors**
- Verify `GROQ_API_KEY` is valid
- On 429/5xx the bot auto-tries the next model in `GROQ_MODELS`
- Check rate limits at console.groq.com

**Group chats**
- 1:1 replies go to the sender; group replies go to the thread. Set `PAGE_ID` so the bot can tell them apart, and make sure the app has group permissions and the page is added to the group

**Database locked / history resets**
- Only one process can write to SQLite at a time
- On Render free the disk is ephemeral, so history resets on redeploy/sleep

## License

MIT