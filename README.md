# Messenger Bot with Groq

Facebook Messenger bot powered by Groq's fast LLM inference (Llama 3.3 70B / Mixtral).

## Features

- 🤖 **Conversational AI** via Groq (streaming responses)
- 💾 **Persistent memory** with SQLite (per-user conversation history)
- ⚡ **Fast responses** - Groq's LPU inference ~100+ tokens/sec
- 🔒 **Secure** - Webhook signature verification
- 🐳 **Docker-ready** - Deploy to Koyeb, Railway, Render, Fly.io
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

## Deploy to Koyeb (Free Tier)

### Option 1: GitHub + Koyeb (Recommended)

```bash
# 1. Initialize git & push to GitHub
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/messenger-bot.git
git push -u origin main

# 2. Deploy on Koyeb
# - Go to https://app.koyeb.com
# - Create App → GitHub → Select repo
# - Builder: Dockerfile
# - Add environment variables (see below)
# - Deploy
```

### Option 2: Koyeb CLI

```bash
# Install CLI
curl -fsSL https://cli.koyeb.com/install.sh | sh

# Deploy
koyeb init --docker .
koyeb app create messenger-bot --docker .
koyeb service create web --app messenger-bot --docker . --port 3000 --env PORT=3000 --env VERIFY_TOKEN=xxx --env PAGE_ACCESS_TOKEN=xxx --env APP_SECRET=xxx --env GROQ_API_KEY=xxx
```

### Environment Variables (Required)

| Variable | Source |
|----------|--------|
| `VERIFY_TOKEN` | Your random string |
| `PAGE_ACCESS_TOKEN` | Meta App → Messenger → Settings |
| `APP_SECRET` | Meta App → Settings → Basic |
| `GROQ_API_KEY` | console.groq.com/keys |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` (default) |
| `SYSTEM_PROMPT` | Bot personality |
| `PORT` | `3000` (Koyeb sets automatically) |
| `MAX_HISTORY` | `20` (messages to remember) |

### Post-Deploy

1. Get your Koyeb URL: `https://your-app.koyeb.app`
2. Update Meta Webhook URL: `https://your-app.koyeb.app/webhook`
3. Verify webhook in Meta Developer Console
4. Test by messaging your page

## Project Structure

```
messengerBot/
├── src/
│   ├── index.ts      # Express server, webhook handlers
│   ├── messenger.ts  # Messenger Send API client
│   ├── groq.ts       # Groq Chat Completions (streaming)
│   ├── db.ts         # SQLite conversation history
│   └── types.ts      # TypeScript interfaces
├── data/             # SQLite database (auto-created)
├── Dockerfile        # Multi-stage build
├── package.json
├── tsconfig.json
└── .env.example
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
User Message
    ↓
POST /webhook (Meta)
    ↓
Verify signature (APP_SECRET)
    ↓
Extract senderId + text
    ↓
Send typing_on
    ↓
Fetch last N messages from SQLite
    ↓
Call Groq (system prompt + history + user message)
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
| **Koyeb Free** | 1 nano instance (0.1 vCPU, 512MB), no spin-down |
| **Groq Free** | 14,400 req/day, 30k tokens/min (Llama 3.3 70B) |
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
- Check rate limits at console.groq.com

**Database locked**
- Only one process can write to SQLite at a time
- Koyeb free tier = 1 instance, so this is fine

## License

MIT