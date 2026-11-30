import { z } from "zod";
import { describe, expect, it } from "vitest";
import { ensurePersonalProject, isVkHiddenProject } from "@bb/db";
import { readJson } from "../helpers/json.js";
import { seedHost, seedPrimaryHost } from "../helpers/seed.js";
import { withTestHarness } from "../helpers/test-app.js";

const projectSchema = z.object({ id: z.string(), name: z.string() });

describe("VK hidden projects HTTP API", () => {
  it("hides experimental_vkHidden projects from list and sidebar-bootstrap, exposes them with includeHidden=true and GET /:id, and rejects path collisions with 409", async () => {
    await withTestHarness(async (harness) => {
      const host = seedHost(harness.deps, { id: "host-vk-hidden" });
      seedPrimaryHost(harness.deps, host.id);
      ensurePersonalProject(harness.db);

      // 1. Create a normal visible project.
      const visRes = await harness.app.request("/api/v1/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Visible Project",
          source: { type: "local_path", hostId: host.id, path: "/tmp/vk-vis" },
        }),
      });
      expect(visRes.status).toBe(201);
      const visible = projectSchema.parse(await readJson(visRes));

      // 2. Attempting to create a hidden project on the same path MUST return 409 and NOT hide Visible Project.
      const clashRes = await harness.app.request("/api/v1/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "CF: clash",
          source: { type: "local_path", hostId: host.id, path: "/tmp/vk-vis" },
          experimental_vkHidden: true,
        }),
      });
      expect(clashRes.status).toBe(409);
      expect(isVkHiddenProject(harness.db, visible.id)).toBe(false);

      // 3. Create a hidden project on its own dedicated path.
      const hidRes = await harness.app.request("/api/v1/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "CF: site.example",
          source: { type: "local_path", hostId: host.id, path: "/tmp/vk-hid" },
          experimental_vkHidden: true,
          experimental_vkOriginPluginId: "content-factory",
        }),
      });
      expect(hidRes.status).toBe(201);
      const hidden = projectSchema.parse(await readJson(hidRes));
      expect(isVkHiddenProject(harness.db, hidden.id)).toBe(true);

      // 4. Default GET /api/v1/projects and sidebar-bootstrap exclude the hidden project.
      const listDefault = z
        .array(projectSchema)
        .parse(await readJson(await harness.app.request("/api/v1/projects")));
      expect(listDefault.map((p) => p.id)).toEqual([visible.id]);

      const sidebar = z
        .object({ projects: z.array(projectSchema) })
        .parse(
          await readJson(
            await harness.app.request("/api/v1/sidebar-bootstrap"),
          ),
        );
      expect(sidebar.projects.map((p) => p.id)).toEqual([visible.id]);

      // 5. GET /api/v1/projects?includeHidden=true returns BOTH projects, and GET /api/v1/projects/:id works.
      const listAll = z
        .array(projectSchema)
        .parse(
          await readJson(
            await harness.app.request("/api/v1/projects?includeHidden=true"),
          ),
        );
      expect(listAll.map((p) => p.id).sort()).toEqual(
        [visible.id, hidden.id].sort(),
      );

      const getHidden = await harness.app.request(
        `/api/v1/projects/${hidden.id}`,
      );
      expect(getHidden.status).toBe(200);
      expect(projectSchema.parse(await readJson(getHidden)).id).toBe(hidden.id);

      // 6. Deleting the hidden project succeeds cleanly.
      const delRes = await harness.app.request(`/api/v1/projects/${hidden.id}`, {
        method: "DELETE",
      });
      expect(delRes.status).toBe(200);
      const getAfterDel = await harness.app.request(
        `/api/v1/projects/${hidden.id}`,
      );
      expect(getAfterDel.status).toBe(404);
    });
  });
});
