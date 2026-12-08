import { describe, expect, it } from "vitest";
import { noopNotifier, type DbNotifier } from "../../src/notifier.js";
import { upsertHost } from "../../src/data/hosts.js";
import {
  createProject,
  createVkHiddenProject,
  deleteProject,
  listPublicProjects,
} from "../../src/data/projects.js";
import {
  filterVisibleVkProjects,
  isVkHiddenProject,
  listVkHiddenProjectIds,
} from "../../src/data/vk-hidden-projects.js";
import { createMigratedConnection } from "../../src/testing.js";

function setup() {
  const db = createMigratedConnection();
  const host = upsertHost(db, noopNotifier, { name: "hidden-host" });
  return { db, host };
}

describe("vk-hidden-projects", () => {
  it("atomically writes the plugin_kv marker before notifying and filters from visible lists", () => {
    const { db, host } = setup();
    const visible = createProject(db, noopNotifier, {
      name: "Visible App",
      source: { type: "local_path", hostId: host.id, path: "/tmp/visible-app" },
    });

    let hiddenAtNotificationTime = false;
    const notifier: DbNotifier = {
      ...noopNotifier,
      notifyProject: (projectId) => {
        hiddenAtNotificationTime = isVkHiddenProject(db, projectId);
      },
    };

    const hidden = createVkHiddenProject(db, notifier, {
      name: "CF: demo.example",
      source: { type: "local_path", hostId: host.id, path: "/tmp/cf-demo" },
      originPluginId: "content-factory",
    });

    expect(hidden.kind).toBe("created");
    if (hidden.kind !== "created") return;
    expect(hiddenAtNotificationTime).toBe(true);
    expect(isVkHiddenProject(db, hidden.project.id)).toBe(true);
    expect(isVkHiddenProject(db, visible.project.id)).toBe(false);
    expect(listVkHiddenProjectIds(db)).toEqual(new Set([hidden.project.id]));

    const allPublic = listPublicProjects(db);
    expect(allPublic.map((p) => p.id)).toContain(visible.project.id);
    expect(allPublic.map((p) => p.id)).toContain(hidden.project.id);
    expect(filterVisibleVkProjects(db, allPublic).map((p) => p.id)).toEqual([
      visible.project.id,
    ]);
  });

  it("refuses path collision with both visible and hidden projects without hiding the existing project", () => {
    const { db, host } = setup();
    const visible = createProject(db, noopNotifier, {
      name: "Existing App",
      source: { type: "local_path", hostId: host.id, path: "/tmp/existing-app" },
    });

    const conflictVisible = createVkHiddenProject(db, noopNotifier, {
      name: "CF: hijack",
      source: { type: "local_path", hostId: host.id, path: "/tmp/existing-app" },
      originPluginId: "content-factory",
    });
    expect(conflictVisible).toEqual({
      kind: "path_conflict",
      existingProjectId: visible.project.id,
    });
    expect(isVkHiddenProject(db, visible.project.id)).toBe(false);

    const hidden = createVkHiddenProject(db, noopNotifier, {
      name: "CF: site-a",
      source: { type: "local_path", hostId: host.id, path: "/tmp/cf-site-a" },
      originPluginId: "content-factory",
    });
    expect(hidden.kind).toBe("created");
    if (hidden.kind !== "created") return;

    const conflictHidden = createVkHiddenProject(db, noopNotifier, {
      name: "CF: site-a-dup",
      source: { type: "local_path", hostId: host.id, path: "/tmp/cf-site-a" },
      originPluginId: "other-plugin",
    });
    expect(conflictHidden).toEqual({
      kind: "path_conflict",
      existingProjectId: hidden.project.id,
    });
  });

  it("clears the plugin_kv marker when deleteProject removes the project", () => {
    const { db, host } = setup();
    const hidden = createVkHiddenProject(db, noopNotifier, {
      name: "CF: temp",
      source: { type: "local_path", hostId: host.id, path: "/tmp/cf-temp" },
      originPluginId: "content-factory",
    });
    expect(hidden.kind).toBe("created");
    if (hidden.kind !== "created") return;

    expect(deleteProject(db, noopNotifier, hidden.project.id)).toBe(true);
    expect(isVkHiddenProject(db, hidden.project.id)).toBe(false);
    expect(listVkHiddenProjectIds(db).size).toBe(0);
  });
});
