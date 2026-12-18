// Replacement for Base44's Core.InvokeLLM, using Claude.
// Default: Vercel AI Gateway (authenticates automatically on Vercel via OIDC; locally
// set AI_GATEWAY_API_KEY). If ANTHROPIC_API_KEY is set, calls Anthropic directly instead.
import { generateObject, generateText, jsonSchema, transcribe, gateway } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';

const GATEWAY_MODEL = process.env.LLM_MODEL || 'anthropic/claude-sonnet-5.5';
const MODEL = process.env.ANTHROPIC_API_KEY
  ? createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5')
  : GATEWAY_MODEL;

// file_urls: public image URLs the model fetches itself.
// images: [{ data: Uint8Array | base64 string, mediaType }] for images we already hold
//         (e.g. MMS media that needs credentials to download).
export async function invokeLLM({ prompt, file_urls, images, response_json_schema }) {
  const content = [{ type: 'text', text: prompt }];
  for (const url of file_urls || []) content.push({ type: 'image', image: new URL(url) });
  for (const img of images || []) content.push({ type: 'image', image: img.data, mediaType: img.mediaType });
  const messages = [{ role: 'user', content }];

  if (response_json_schema) {
    const { object } = await generateObject({ model: MODEL, messages, schema: jsonSchema(response_json_schema) });
    return object;
  }
  const { text } = await generateText({ model: MODEL, messages });
  return text;
}

// Voice notes -> text, via the AI Gateway (handles Hebrew and English).
const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL || 'openai/gpt-4o-mini-transcribe';
export async function transcribeAudio({ data }) {
  const audio = typeof data === 'string' ? Buffer.from(data, 'base64') : data;
  const { text } = await transcribe({ model: gateway.transcriptionModel(TRANSCRIBE_MODEL), audio });
  return text;
}
