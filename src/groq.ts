import axios, { AxiosInstance, AxiosError } from 'axios';
import { GroqMessage, GroqChatCompletionRequest, GroqChatCompletionResponse, GroqStreamChunk } from './types';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Free tier models in preference order (as of 2025)
const DEFAULT_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
] as const;

type GroqModel = typeof DEFAULT_MODELS[number];

class GroqClient {
  private client: AxiosInstance;
  private apiKey: string;
  private modelChain: GroqModel[];
  private systemPrompt: string;

  constructor() {
    this.apiKey = process.env.GROQ_API_KEY || '';
    this.systemPrompt = process.env.SYSTEM_PROMPT || 'You are a helpful assistant.';

    if (!this.apiKey) {
      throw new Error('GROQ_API_KEY not set in environment');
    }

    // Build model chain from env
    const envModels = process.env.GROQ_MODELS?.split(',').map(m => m.trim()).filter(Boolean) ?? [];
    if (envModels.length > 0) {
      this.modelChain = envModels as GroqModel[];
    } else if (process.env.GROQ_MODEL) {
      this.modelChain = [process.env.GROQ_MODEL as GroqModel];
    } else {
      this.modelChain = [...DEFAULT_MODELS];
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

  private shouldFallback(error: unknown): boolean {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      return status === 429 || (status !== undefined && status >= 500);
    }
    return false;
  }

  private getMaxTokens(model: string): number {
    // gpt-oss models use reasoning tokens, need more headroom
    return model.startsWith('openai/gpt-oss') ? 4096 : 2048;
  }

  private async *tryModels(messages: GroqMessage[], stream: boolean): AsyncGenerator<string, void, unknown> {
    let lastError: unknown;

    for (const model of this.modelChain) {
      try {
        const request: GroqChatCompletionRequest = {
          model,
          messages: [{ role: 'system', content: this.systemPrompt }, ...messages],
          temperature: 0.7,
          max_tokens: this.getMaxTokens(model),
          stream,
        };

        const response = await this.client.post('', request, {
          responseType: stream ? 'stream' : 'json',
        });

        console.log(`[Groq] Using model: ${model}`);
        
        if (stream) {
          for await (const chunk of this.parseStream(response.data as unknown as NodeJS.ReadableStream)) {
            yield chunk;
          }
          return;
        } else {
          const content = response.data.choices[0]?.message?.content || '';
          yield content;
          return;
        }
      } catch (error) {
        lastError = error;
        const status = axios.isAxiosError(error) ? error.response?.status : 'unknown';
        console.warn(`[Groq] Model ${model} failed (${status}), trying next...`);
        if (!this.shouldFallback(error)) throw error;
      }
    }

    throw lastError;
  }

  async *chatCompletionStream(messages: GroqMessage[]): AsyncGenerator<string, void, unknown> {
    for await (const chunk of this.tryModels(messages, true)) {
      yield chunk;
    }
  }

  async chatCompletion(messages: GroqMessage[]): Promise<string> {
    for await (const content of this.tryModels(messages, false)) {
      return content;
    }
    return '';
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