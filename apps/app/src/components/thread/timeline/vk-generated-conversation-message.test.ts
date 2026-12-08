import { describe, expect, it } from "vitest";
import { generatedConversationTitle } from "./GeneratedConversationMessage.js";

describe("generatedConversationTitle — VK delivered-label", () => {
  it("titles a detached result with the plugin's label for the finished call (VK delivered-label)", () => {
    const title = generatedConversationTitle({
      sourceKind: "system",
      sourceName: "BB",
      sourceThreadId: null,
      sourceIsPluginSideChat: false,
      systemMessageKind: "tool-result-delivered",
      systemMessageSubject: {
        kind: "tool-call",
        toolName: "lane_pilot_ask_owner",
        suppress: false,
        label: "Владелец ответил",
      },
    });

    expect(title.plain).toBe("Владелец ответил");
    expect(title.segments).toHaveLength(1);
  });
});
