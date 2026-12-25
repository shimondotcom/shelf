import { api } from "@/api/client";

// Signing up on the web is the same step: a new address gets a new account.
export const signIn = () => api.auth.redirectToLogin(window.location.origin + "/dashboard");
