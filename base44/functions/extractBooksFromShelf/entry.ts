import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { usePhotoScans, planUrl } from "../../shared/plans.ts";

// Reads a photo of a bookshelf (spines facing out) and returns a list of
// { title, author } guesses using an AI vision model. It does NOT verify the
// books — that's done separately via bulkLookupBooks against ISBNdb.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { image_url } = await req.json();
    if (!image_url) return Response.json({ error: 'image_url is required' }, { status: 400 });

    const quota = await usePhotoScans(base44.asServiceRole.entities, user.email, 1);
    if (!quota.ok) {
      return Response.json({
        error: `You've used your ${quota.limit} free photo scans this month. Shelf Plus has no limit.`,
        upgrade: true, upgrade_url: planUrl(),
      }, { status: 402 });
    }

    const result = await base44.integrations.Core.InvokeLLM({
      prompt: `You are looking at a photograph of a bookshelf. The books are shown by their SPINES, so titles and author names may be partially visible, truncated, or at an angle.

Identify every distinct book you can read in the image. For each book, return your best guess of its full title and author (expand truncated titles to the full known title where you recognize the book).

Rules:
- Only include books you can actually read text from. Do not invent books.
- If you cannot make out the author, leave author as an empty string.
- Count the total number of distinct book spines you can see, even ones you can't read.
- Return them in the order they appear (left to right, top to bottom).`,
      file_urls: [image_url],
      response_json_schema: {
        type: 'object',
        properties: {
          total_spines_detected: {
            type: 'number',
            description: 'Approximate total number of distinct book spines visible in the image, including unreadable ones.',
          },
          books: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                author: { type: 'string' },
              },
              required: ['title'],
            },
          },
        },
        required: ['total_spines_detected', 'books'],
      },
    });

    const books = (result.books || []).filter((b) => b.title && b.title.trim());
    return Response.json({
      total_spines_detected: result.total_spines_detected || books.length,
      books,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});