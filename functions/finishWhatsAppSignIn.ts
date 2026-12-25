import { finishSignIn } from '../server/signIn.js';

// Signs in a computer with the digits Dewey texted (server/signIn.js). Open to everyone:
// nobody is signed in yet. The browser trades token_hash for a session.
Deno.serve(async (req) => {
  try {
    const { secret, digits } = await req.json();
    return Response.json(await finishSignIn({ secret, digits }));
  } catch (error) {
    console.error('finishWhatsAppSignIn', error);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
