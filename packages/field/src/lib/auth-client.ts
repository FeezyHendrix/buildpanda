import { createAuthClient } from "better-auth/react";
import { organizationClient } from "better-auth/client/plugins";
import { authPayloadFetch } from "./payload-fetch";
import { API_BASE_URL } from "./api-base-url";
export { API_BASE_URL } from "./api-base-url";
export const authClient = createAuthClient({ baseURL: API_BASE_URL, fetchOptions: { customFetchImpl: authPayloadFetch, credentials: "include" }, plugins: [organizationClient()] });
export const { useSession, signIn, signOut } = authClient;
