// LLM helper (Core.InvokeLLM), using Claude.
// Default: Vercel AI Gateway (authenticates automatically on Vercel via OIDC; locally
// set AI_GATEWAY_API_KEY). If ANTHROPIC_API_KEY is set, calls Anthropic directly instead.
import { generateObject, generateText, jsonSchema, transcribe, gateway } from 'ai';
import { anthropic, createAnthropic } from '@ai-sdk/anthropic';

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

// Text only, with web search when the model decides it needs it. Searching is done by
// Anthropic ($10 per 1,000 searches), so no other company sees the question.
// without: sites the search leaves out. file_urls: public image URLs to look at as well.
export async function searchLLM({ prompt, searches = 3, without, file_urls = [] }) {
  const { content } = await generateText({
    model: MODEL, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...file_urls.map((url) => ({ type: 'image', image: new URL(url) }))] }], tools: { web_search: anthropic.tools.webSearch_20250305({ maxUses: searches, ...(without && { blockedDomains: without }) }) }, abortSignal: AbortSignal.timeout(75000),
  });
  // What it wrote before searching ("Let me look that up") isn't the answer.
  const from = content.findLastIndex((p) => p.type === 'tool-call' || p.type === 'tool-result') + 1;
  return content.slice(from).filter((p) => p.type === 'text').map((p) => p.text).join('');
}

// Voice notes -> text, via the AI Gateway (handles Hebrew and English).
const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL || 'openai/gpt-4o-mini-transcribe';
export async function transcribeAudio({ data }) {
  const audio = typeof data === 'string' ? Buffer.from(data, 'base64') : data;
  const { text } = await transcribe({ model: gateway.transcriptionModel(TRANSCRIBE_MODEL), audio });
  return text;
}
