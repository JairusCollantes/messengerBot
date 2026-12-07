// Shared TypeScript interfaces

export interface WebhookEvent {
  object: string;
  entry: Entry[];
}

export interface Entry {
  id: string;
  time: number;
  messaging: MessagingEvent[];
}

export interface MessagingEvent {
  sender: { id: string };
  recipient: { id: string };
  timestamp: number;
  message?: Message;
  postback?: Postback;
}

export interface Message {
  mid: string;
  text?: string;
  attachments?: Attachment[];
  is_echo?: boolean;
  tags?: string[];
}

export interface Attachment {
  type: 'image' | 'video' | 'audio' | 'file' | 'location';
  payload: {
    url: string;
    sticker_id?: string;
  };
}

export interface Postback {
  payload: string;
}

export interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ConversationMessage {
  id: number;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface SendMessagePayload {
  messaging_type: 'RESPONSE' | 'UPDATE' | 'MESSAGE_TAG';
  recipient: { id: string };
  message: {
    text?: string;
    attachment?: Attachment;
    quick_replies?: QuickReply[];
  };
  notification_type?: 'REGULAR' | 'SILENT_PUSH' | 'NO_PUSH';
}

export interface QuickReply {
  content_type: 'text' | 'user_phone_number' | 'user_email';
  title: string;
  payload: string;
  image_url?: string;
}

export interface SenderActionPayload {
  messaging_type: 'RESPONSE';
  recipient: { id: string };
  sender_action: 'typing_on' | 'typing_off' | 'mark_seen';
}

export interface GroqChatCompletionRequest {
  model: string;
  messages: GroqMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

export interface GroqChatCompletionResponse {
  id: string;
  choices: Array<{
    index: number;
    message: GroqMessage;
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface GroqStreamChunk {
  id: string;
  choices: Array<{
    index: number;
    delta: Partial<GroqMessage>;
    finish_reason: string | null;
  }>;
}