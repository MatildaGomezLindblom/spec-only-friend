// src/renderer/api.ts
export async function askPet(prompt: string): Promise<string> {
    const res = await fetch("http://localhost:3000/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
  
    const data = await res.json();
  
    if (!res.ok) {
      // backend returns { error, code? } on errors
      const msg =
        (data && data.error) ||
        `Request failed with status ${res.status}`;
      throw new Error(msg);
    }
  
    // success: { result: string }
    return data.result as string;
  }

export interface GitCommit {
  hash: string;
  message: string;
  author: string;
  date: string;
}

export async function getGitCommits(
  limit: number = 10,
  repoPath?: string,
): Promise<{
  success: boolean;
  commits: GitCommit[];
  error?: string;
}> {
  try {
    const result = await window.electron.ipcRenderer.invoke(
      'git-commits',
      limit,
      repoPath,
    );
    return result;
  } catch (error) {
    return {
      success: false,
      commits: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export async function getGitRemote(repoPath?: string): Promise<{
  success: boolean;
  remote: string | null;
  path?: string;
  error?: string;
}> {
  try {
    const result = await window.electron.ipcRenderer.invoke(
      'git-remote',
      repoPath,
    );
    return result;
  } catch (error) {
    return {
      success: false,
      remote: null,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
  