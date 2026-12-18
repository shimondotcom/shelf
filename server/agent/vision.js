// Reads a photo of books (spines or covers) and returns what the model can identify,
// with a confidence level per book so the agent knows what to confirm with the person.
import { invokeLLM } from '../llm.js';

const PROMPT = `You are looking at a photo someone texted of their books. It may show spines on a shelf, a stack, or covers on a table.

Identify every distinct book. For each one return:
- title: the full known title (expand truncated spine text when you recognise the book)
- author: the author, or "" if you can't tell
- visible_text: the exact text you can actually read for this book
- confidence: "high" if the title is clearly legible and you are sure which book it is; "medium" if partly legible or you are inferring from partial text; "low" if you are mostly guessing

Rules:
- Do not invent books. Only include books whose text you can at least partly read.
- Also count the spines or covers you can see but cannot read at all (unreadable_count).
- Order books as they appear: left to right, top to bottom.`;

const SCHEMA = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          author: { type: 'string' },
          visible_text: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['title', 'author', 'visible_text', 'confidence'],
      },
    },
    unreadable_count: { type: 'number' },
  },
  required: ['books', 'unreadable_count'],
};

// image: { url } for a public URL, or { data, mediaType } for bytes we downloaded.
export async function identifyBooks(image, { llm = invokeLLM } = {}) {
  const args = { prompt: PROMPT, response_json_schema: SCHEMA };
  if (image.url) args.file_urls = [image.url];
  else args.images = [image];
  const result = await llm(args);
  const books = (result?.books || [])
    .filter((b) => b.title && b.title.trim())
    .map((b) => ({ ...b, title: b.title.trim(), author: (b.author || '').trim() }));
  return { books, unreadable_count: Math.max(0, Math.round(result?.unreadable_count || 0)) };
}
