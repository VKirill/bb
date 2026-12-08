import {
  createNodeBbSdk,
  createNodeWebsocketFactory,
  type BbSdk,
} from "@bb/sdk/node";
import {
  CALLER_THREAD_HEADER_NAME,
  CALLER_THREAD_TOKEN_HEADER_NAME,
  CLI_REQUEST_HEADER_NAME,
  THREAD_TOKEN_ENV_NAME,
} from "@bb/config/app-surface";
import { loadCliServerHeaders } from "@bb/config/cli";
import type { Dispatcher } from "undici";
import { resolveContextThreadId } from "./context-env.js";
import {
  deviceRequestHeaders,
  freshDeviceCredential,
  isRetryableDeviceFailure,
  resolveServerAuthorization,
  websocketHeaders,
  type ServerAuthorization,
} from "./server-auth.js";
import { isOwnerSignedRequest, ownerSignatureHeaders } from "./vk-owner-key.js"; // VK EXPERIMENTAL

type CliRequestInit = RequestInit & { dispatcher?: Dispatcher };

function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  return (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
}

function isReplayableBody(body: RequestInit["body"]): boolean {
  return (
    body === undefined ||
    body === null ||
    typeof body === "string" ||
    body instanceof URLSearchParams ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof ArrayBuffer
  );
}

// VK EXPERIMENTAL: tell the server who is calling (see vk-rpc-caller.ts on the server).
// Inside an agent session BB_VK_THREAD_TOKEN is set by core; the CLI sends it as a header.
// Outside a session the CLI signs owner-relevant requests with the paired owner key
// (vk-owner-key.ts); the hub verifies the signature only when owner login is enabled.
async function requestBodyBytes(
  input: RequestInfo | URL,
  init?: CliRequestInit,
): Promise<{ bytes: Uint8Array | undefined; known: boolean }> {
  const body = init?.body;
  if (body === undefined || body === null) {
    if (input instanceof Request && init?.body === undefined) {
      return {
        bytes: new Uint8Array(await input.clone().arrayBuffer()),
        known: true,
      };
    }
    return { bytes: undefined, known: true };
  }
  if (typeof body === "string") {
    return { bytes: new TextEncoder().encode(body), known: true };
  }
  if (body instanceof Uint8Array) return { bytes: body, known: true };
  if (body instanceof ArrayBuffer) {
    return { bytes: new Uint8Array(body), known: true };
  }
  if (body instanceof URLSearchParams) {
    return { bytes: new TextEncoder().encode(body.toString()), known: true };
  }
  return { bytes: undefined, known: false };
}

async function withVkCallerHeaders(
  input: RequestInfo | URL,
  init?: CliRequestInit,
): Promise<CliRequestInit> {
  const headers = new Headers(init?.headers);
  const token = process.env.BB_VK_THREAD_TOKEN;
  if (token) headers.set("x-bb-vk-thread-token", token);
  headers.set(
    "x-bb-vk-client",
    token || process.env.BB_THREAD_ID ? "cli-in-thread" : "cli",
  );
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  const rawUrl =
    typeof input === "string" || input instanceof URL ? input : input.url;
  let url: URL | null = null;
  try {
    url = new URL(rawUrl);
  } catch {
    url = null;
  }
  if (url !== null && isOwnerSignedRequest(method, url)) {
    const { bytes, known } = await requestBodyBytes(input, init);
    if (known) {
      const signed = ownerSignatureHeaders({ method, url, body: bytes });
      for (const [name, value] of Object.entries(signed ?? {})) {
        headers.set(name, value);
      }
    }
  }
  return { ...init, headers };
}

export function cliFetch(
  input: RequestInfo | URL,
  init?: CliRequestInit,
): Promise<Response> {
  const headers = new Headers(loadCliServerHeaders());
  new Headers(init?.headers).forEach((value, name) => {
    headers.set(name, value);
  });
  return (async () => {
    const vkInit = await withVkCallerHeaders(input, { ...init, headers });
    const vkHeaders = new Headers(vkInit.headers);
    const url = requestUrl(input);
    const auth: ServerAuthorization = vkHeaders.has("authorization")
      ? { kind: "none" }
      : resolveServerAuthorization(url);
    if (auth.kind === "local") {
      vkHeaders.set("authorization", auth.authorization);
      return fetch(input, { ...vkInit, headers: vkHeaders });
    }
    if (auth.kind === "none") return fetch(input, { ...vkInit, headers: vkHeaders });
    const method = requestMethod(input, vkInit);
    const send = async (forceRenew: boolean): Promise<Response> => {
      const credential = await freshDeviceCredential(auth, { forceRenew });
      const signed = new Headers(vkHeaders);
      for (const [name, value] of Object.entries(
        await deviceRequestHeaders(credential, method, url),
      )) {
        signed.set(name, value);
      }
      return fetch(input, { ...vkInit, headers: signed });
    };
    const response = await send(false);
    if (
      isReplayableBody(vkInit.body) &&
      (await isRetryableDeviceFailure(response))
    ) {
      return send(true);
    }
    return response;
  })();
}

function cliSdkFetch(timeoutMs: number | undefined): typeof cliFetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set(CLI_REQUEST_HEADER_NAME, "1");
    const callerThreadId = resolveContextThreadId();
    if (callerThreadId !== undefined) {
      headers.set(CALLER_THREAD_HEADER_NAME, callerThreadId);
      const threadToken = process.env[THREAD_TOKEN_ENV_NAME];
      if (threadToken) {
        headers.set(CALLER_THREAD_TOKEN_HEADER_NAME, threadToken);
      }
    }
    if (timeoutMs === undefined) return cliFetch(input, { ...init, headers });
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    return cliFetch(input, {
      ...init,
      headers,
      signal: init?.signal
        ? AbortSignal.any([init.signal, timeoutSignal])
        : timeoutSignal,
    });
  };
}

export function createCliBbSdk(baseUrl: string, timeoutMs?: number): BbSdk {
  return createNodeBbSdk({
    baseUrl,
    fetch: cliSdkFetch(timeoutMs),
    websocket: createNodeWebsocketFactory({ headers: websocketHeaders }),
  });
}
