import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { WebhookEvent, MessagingEvent, GroqMessage } from './types';
import { messenger } from './messenger';
import { groq } from './groq';
import { getHistory, appendMessage, clearHistory } from './db';

const app = express();
const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || '';
const APP_SECRET = process.env.APP_SECRET || '';
const MAX_HISTORY = parseInt(process.env.MAX_HISTORY || '20', 10);
const PAGE_ID = process.env.PAGE_ID || '';

if (!VERIFY_TOKEN || !APP_SECRET) {
  console.error('❌ Missing required env vars: VERIFY_TOKEN, APP_SECRET');
  process.exit(1);
}

app.use(express.json({ verify: rawBodyBuffer }));
app.use(express.urlencoded({ extended: true }));

let rawBody = '';
function rawBodyBuffer(req: Request, res: Response, buf: Buffer) {
  rawBody = buf.toString('utf8');
}

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Webhook verification (GET)
app.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Webhook verified');
    return res.status(200).send(challenge);
  }

  console.warn('❌ Webhook verification failed');
  res.sendStatus(403);
});

// Webhook handler (POST)
app.post('/webhook', async (req: Request, res: Response) => {
  // Verify signature
  const signature = req.headers['x-hub-signature-256'] as string;
  if (!verifySignature(signature, rawBody)) {
    console.warn('❌ Invalid signature');
    return res.sendStatus(401);
  }

  const body: WebhookEvent = req.body;

  if (body.object !== 'page') {
    return res.sendStatus(404);
  }

  // Process each entry asynchronously
  for (const entry of body.entry) {
    for (const event of entry.messaging) {
      processEvent(event).catch(err => console.error('Event processing error:', err));
    }
  }

  res.sendStatus(200);
});

async function processEvent(event: MessagingEvent): Promise<void> {
  // 1:1 chats: recipient.id is the Page itself, so reply to the sender.
  // Groups: recipient.id is the thread id — reply there (detected via PAGE_ID).
  const isGroup = PAGE_ID !== '' && event.recipient.id !== PAGE_ID;
  const threadId = isGroup ? event.recipient.id : event.sender.id;
  console.log(`Event from ${event.sender.id} → thread ${threadId}${isGroup ? ' (group)' : ''}`);

  // Handle postbacks (button clicks, get started, etc.)
  if (event.postback) {
    await handlePostback(threadId, event.postback.payload);
    return;
  }

  // Handle messages
  if (event.message && !event.message.is_echo) {
    await handleMessage(threadId, event.message);
  }
}

async function handlePostback(threadId: string, payload: string): Promise<void> {
  console.log(`Postback from ${threadId}: ${payload}`);

  if (payload === 'GET_STARTED' || payload === 'RESTART') {
    clearHistory(threadId);
    await messenger.sendText(threadId, 'Hey! I\'m ready to chat. What\'s on your mind?');
  }
}

async function handleMessage(threadId: string, message: { text?: string; attachments?: any[] }): Promise<void> {
  if (message.attachments?.length) {
    await messenger.sendText(threadId, 'I can only handle text messages right now. 😊');
    return;
  }

  const text = message.text?.trim();
  if (!text) return;

  // Handle special commands
  if (text.toLowerCase() === '/clear' || text.toLowerCase() === '/reset') {
    clearHistory(threadId);
    await messenger.sendText(threadId, 'Conversation history cleared. Fresh start! 🆕');
    return;
  }

  if (text.toLowerCase() === '/help') {
    await messenger.sendText(threadId, 
      'Commands:\n' +
      '• /clear — Clear conversation history\n' +
      '• /help — Show this help\n' +
      '• Just type to chat!'
    );
    return;
  }

  await processChat(threadId, text);
}

async function processChat(threadId: string, userText: string): Promise<void> {
  try {
    // Send typing indicator
    await messenger.sendTypingOn(threadId);

    // Get conversation history
    const history = getHistory(threadId, MAX_HISTORY - 1); // -1 for current message
    const messages: GroqMessage[] = [
      ...history.map(m => ({ role: m.role, content: m.content })),
      { role: 'user', content: userText },
    ];

    // Save user message
    appendMessage(threadId, 'user', userText);

    // Stream response from Groq
    let fullResponse = '';
    let chunkCount = 0;
    const CHUNK_FLUSH_SIZE = 3; // Send message every N chunks

    for await (const chunk of groq.chatCompletionStream(messages)) {
      fullResponse += chunk;
      chunkCount++;

      // Send partial response periodically to avoid 2000 char limit
      if (chunkCount % CHUNK_FLUSH_SIZE === 0 && fullResponse.length > 50) {
        await messenger.sendText(threadId, fullResponse);
        fullResponse = '';
      }
    }

    // Send remaining
    if (fullResponse.trim()) {
      await messenger.sendText(threadId, fullResponse);
    }

    // Save assistant response
    if (fullResponse || chunkCount > 0) {
      // Reconstruct full response from history + new
      const assistantMsg = messages[messages.length - 1]?.content || '';
      // Actually we need the full response - let's track it properly
      appendMessage(threadId, 'assistant', fullResponse || '[empty response]');
    }

  } catch (error) {
    console.error('Chat processing error:', error);
    await messenger.sendText(threadId, 'Sorry, something went wrong. Try again? 🤔');
  } finally {
    await messenger.sendTypingOff(threadId);
  }
}

function verifySignature(signature: string, payload: string): boolean {
  if (!signature || !signature.startsWith('sha256=')) return false;
  const expectedHash = crypto
    .createHmac('sha256', APP_SECRET)
    .update(payload)
    .digest('hex');
  const receivedHash = signature.slice(7);
  return crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(receivedHash));
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down...');
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Webhook: http://localhost:${PORT}/webhook`);
  console.log(`🏥 Health: http://localhost:${PORT}/health`);
});

export { app };