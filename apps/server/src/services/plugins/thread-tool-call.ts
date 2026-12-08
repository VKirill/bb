import type { Thread, ToolCallResponse } from "@bb/domain";
import type { LoggedPendingInteractionWorkSessionDeps } from "../../types.js";
import {
  findPluginAgentTool,
  invokePluginAgentTool,
} from "./plugin-agent-contributions.js";
import { deliverDetachedToolResult } from "./detached-tool-result-delivery.js";
import { requirePluginToolCallRegistry } from "./plugin-tool-calls.js";
// VK EXPERIMENTAL: the calling plugin's own thread metadata inside the tool's ctx.
import { vkToolContextPluginMetadata } from "../../internal/vk-tool-ctx-metadata.js";

interface RunThreadPluginToolCallArgs {
  arguments: unknown;
  callId: string;
  roundTrip: AbortSignal;
  thread: Pick<Thread, "id" | "projectId">;
  tool: string;
}

export function runThreadPluginToolCall(
  deps: LoggedPendingInteractionWorkSessionDeps,
  args: RunThreadPluginToolCallArgs,
): Promise<ToolCallResponse> | null {
  const pluginTool = findPluginAgentTool(args.tool);
  if (!pluginTool) {
    return null;
  }
  const { thread } = args;
  return requirePluginToolCallRegistry().run({
    pluginId: pluginTool.pluginId,
    threadId: thread.id,
    callId: args.callId,
    toolName: args.tool,
    roundTrip: args.roundTrip,
    invoke: (signal) =>
      invokePluginAgentTool(pluginTool, {
        input: args.arguments,
        ctx: {
          threadId: thread.id,
          projectId: thread.projectId,
          signal,
          // VK EXPERIMENTAL
          experimental_vkPluginMetadata: vkToolContextPluginMetadata(deps, {
            threadId: thread.id,
            pluginId: pluginTool.pluginId,
          }),
        },
      }),
    onDetachedResult: ({ response, wakeIdleThread, dispatch }) =>
      deliverDetachedToolResult(deps, {
        threadId: thread.id,
        toolName: args.tool,
        presentation: pluginTool.record.presentation,
        response,
        wakeIdleThread,
        dispatch,
      }),
  });
}

export function unsupportedToolCallResponse(tool: string): ToolCallResponse {
  return {
    success: false,
    contentItems: [{ type: "inputText", text: `Unsupported tool: ${tool}` }],
  };
}
