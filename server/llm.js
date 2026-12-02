// Replacement for Base44's Core.InvokeLLM, using Claude via the Vercel AI Gateway.
// On Vercel the gateway authenticates automatically (OIDC); locally set AI_GATEWAY_API_KEY.
import { generateObject, generateText, jsonSchema } from 'ai';

const MODEL = process.env.LLM_MODEL || 'anthropic/claude-sonnet-5.5';

export async function invokeLLM({ prompt, file_urls, response_json_schema }) {
  const content = [{ type: 'text', text: prompt }];
  for (const url of file_urls || []) content.push({ type: 'image', image: new URL(url) });
  const messages = [{ role: 'user', content }];

  if (response_json_schema) {
    const { object } = await generateObject({ model: MODEL, messages, schema: jsonSchema(response_json_schema) });
    return object;
  }
  const { text } = await generateText({ model: MODEL, messages });
  return text;
}
