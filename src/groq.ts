import axios, { AxiosInstance } from 'axios';
import { GroqMessage, GroqChatCompletionRequest, GroqChatCompletionResponse, GroqStreamChunk } from './types';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

class GroqClient {
  private client: AxiosInstance;
  private apiKey: string;
  private model: string;
  private systemPrompt: string;

  constructor() {
    this.apiKey = process.env.GROQ_API_KEY || '';
    this.model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
    this.systemPrompt = process.env.SYSTEM_PROMPT || 'You are a helpful assistant.';

    if (!this.apiKey) {
      throw new Error('GROQ_API_KEY not set in environment');
    }

    this.client = axios.create({
      baseURL: GROQ_API_URL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    });
  }

  async *chatCompletionStream(messages: GroqMessage[]): AsyncGenerator<string, void, unknown> {
    const request: GroqChatCompletionRequest = {
      model: this.model,
      messages: [{ role: 'system', content: this.systemPrompt }, ...messages],
      temperature: 0.7,
      max_tokens: 2048,
      stream: true,
    };

    const response = await this.client.post('', request, {
      responseType: 'stream',
    });

    // response.data is a ReadableStream when responseType: 'stream'
    for await (const chunk of this.parseStream(response.data as unknown as NodeJS.ReadableStream)) {
      yield chunk;
    }
  }

  async chatCompletion(messages: GroqMessage[]): Promise<string> {
    const request: GroqChatCompletionRequest = {
      model: this.model,
      messages: [{ role: 'system', content: this.systemPrompt }, ...messages],
      temperature: 0.7,
      max_tokens: 2048,
      stream: false,
    };

    const response = await this.client.post<GroqChatCompletionResponse>('', request);
    return response.data.choices[0]?.message?.content || '';
  }

  private async *parseStream(stream: NodeJS.ReadableStream): AsyncGenerator<string, void, unknown> {
    let buffer = '';

    for await (const chunk of stream) {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') return;

          try {
            const parsed: GroqStreamChunk = JSON.parse(data);
            const content = parsed.choices[0]?.delta?.content;
            if (content) yield content;
          } catch {
            // Ignore parse errors for incomplete chunks
          }
        }
      }
    }
  }
}

export const groq = new GroqClient();