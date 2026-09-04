export const GIST_FILENAME = "yasiwang-progress.json";

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function readResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`GitHub：${body.message || "请求失败"}（${response.status}）`);
  return body;
}

export function createGistSyncService({ fetchImpl = globalThis.fetch } = {}) {
  return {
    async testConnection(token) {
      if (!token) throw new Error("请先填写 GitHub Token");
      const user = await readResponse(await fetchImpl("https://api.github.com/user", { headers: headers(token) }));
      await readResponse(await fetchImpl("https://api.github.com/gists?per_page=1", { headers: headers(token) }));
      return { login: user.login || "GitHub" };
    },

    async push({ token, gistId, backup }) {
      if (!token) throw new Error("请先填写 GitHub Token");
      const body = {
        description: "雅思单词学习进度（自动备份）",
        public: false,
        files: { [GIST_FILENAME]: { content: JSON.stringify(backup) } },
      };
      const url = gistId ? `https://api.github.com/gists/${encodeURIComponent(gistId)}` : "https://api.github.com/gists";
      const result = await readResponse(await fetchImpl(url, {
        method: gistId ? "PATCH" : "POST",
        headers: headers(token),
        body: JSON.stringify(body),
      }));
      return { gistId: result.id || gistId };
    },

    async pull({ token, gistId }) {
      if (!token) throw new Error("请先填写 GitHub Token");
      if (!gistId) throw new Error("请先备份一次，或填写 Gist ID");
      const result = await readResponse(await fetchImpl(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, { headers: headers(token) }));
      const file = result.files?.[GIST_FILENAME];
      if (!file?.content) throw new Error(`Gist 中没有 ${GIST_FILENAME}`);
      try { return JSON.parse(file.content); } catch { throw new Error("云端备份格式损坏"); }
    },
  };
}
