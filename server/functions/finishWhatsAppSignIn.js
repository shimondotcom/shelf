// Generated from functions/finishWhatsAppSignIn.ts by scripts/port-functions.mjs. Do not edit by hand.
import { finishSignIn } from "../signIn.js";
var stdin_default = (async (req) => {
  try {
    const { secret, digits } = await req.json();
    return Response.json(await finishSignIn({ secret, digits }));
  } catch (error) {
    console.error("finishWhatsAppSignIn", error);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
});
export {
  stdin_default as default
};
