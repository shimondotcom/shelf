// Replacement for Base44's Core.InvokeLLM, using Claude via the Vercel AI Gateway.
// On Vercel the gateway authenticates automatically (OIDC); locally set AI_GATEWAY_API_KEY.
import { generateObject, generateText, jsonSchema } from 'ai';

const MODEL = process.env.LLM_MODEL || 'anthropic/claude-sonnet-5.5';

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
