import axios, { AxiosInstance } from 'axios';
import { SendMessagePayload, SenderActionPayload, QuickReply } from './types';

const GRAPH_API_VERSION = 'v27.0';
const GRAPH_API_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

class MessengerClient {
  private client: AxiosInstance;
  private pageAccessToken: string;

  constructor() {
    this.pageAccessToken = process.env.PAGE_ACCESS_TOKEN || '';
    if (!this.pageAccessToken) {
      throw new Error('PAGE_ACCESS_TOKEN not set in environment');
    }

    this.client = axios.create({
      baseURL: GRAPH_API_URL,
      timeout: 10000,
    });
  }

  private getAuthParams() {
    return { access_token: this.pageAccessToken };
  }

  async sendText(recipientId: string, text: string, quickReplies?: QuickReply[]): Promise<void> {
    const payload: SendMessagePayload = {
      messaging_type: 'RESPONSE',
      recipient: { id: recipientId },
      message: { text: text.substring(0, 2000), quick_replies: quickReplies },
    };
    await this.post('/me/messages', payload);
  }

  async sendTypingOn(recipientId: string): Promise<void> {
    await this.sendSenderAction(recipientId, 'typing_on');
  }

  async sendTypingOff(recipientId: string): Promise<void> {
    await this.sendSenderAction(recipientId, 'typing_off');
  }

  async markSeen(recipientId: string): Promise<void> {
    await this.sendSenderAction(recipientId, 'mark_seen');
  }

  private async sendSenderAction(recipientId: string, action: 'typing_on' | 'typing_off' | 'mark_seen'): Promise<void> {
    const payload: SenderActionPayload = {
      messaging_type: 'RESPONSE',
      recipient: { id: recipientId },
      sender_action: action,
    };
    await this.post('/me/messages', payload);
  }

  private async post(endpoint: string, data: unknown): Promise<void> {
    try {
      await this.client.post(endpoint, data, { params: this.getAuthParams() });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error(`Messenger API error:`, JSON.stringify(error.response?.data || error.message));
      }
      throw error;
    }
  }

  async getUserProfile(userId: string): Promise<{ first_name: string; last_name: string; profile_pic: string } | null> {
    try {
      const response = await this.client.get(`/${userId}`, {
        params: { ...this.getAuthParams(), fields: 'first_name,last_name,profile_pic' },
      });
      return response.data;
    } catch {
      return null;
    }
  }
}

export const messenger = new MessengerClient();