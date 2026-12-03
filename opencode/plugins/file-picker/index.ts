import { Plugin } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { readdir } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { FilePickerRpc } from "./rpc"

const MAX_FILES = 15_000
const MAX_CONSUMED_HISTORY = 50
const FALLBACK_SKIP_DIRS = new Set([".git", "node_modules", ".next", ".turbo", "dist", "target"])

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  signal?: AbortSignal,
): Promise<{ stdout: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { cwd, maxBuffer: 16 * 1024 * 1024, signal },
      (error, stdout) => {
        if (!error) {
          resolve({ stdout: String(stdout), code: 0 })
          return
        }
        const err = error as NodeJS.ErrnoException & { code?: number | string }
        if (err.code === "ENOENT" || err.name === "AbortError") {
          reject(err)
          return
        }
        resolve({
          stdout: String(stdout ?? ""),
          code: typeof err.code === "number" ? err.code : 1,
        })
      },
    )
  })
}

function collectPathsWithDirs(stdout: string): string[] {
  const seen = new Set<string>()
  const files: string[] = []
  const dirs: string[] = []

  for (const raw of stdout.split(/\r?\n/)) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const normalized = trimmed.replaceAll("\\", "/").replace(/^\.\//, "")
    if (!normalized) continue

    if (!seen.has(normalized)) {
      seen.add(normalized)
      files.push(normalized)
    }

    let slashIdx = normalized.indexOf("/")
    while (slashIdx !== -1) {
      const dir = normalized.slice(0, slashIdx + 1)
      if (!seen.has(dir)) {
        seen.add(dir)
        dirs.push(dir)
      }
      slashIdx = normalized.indexOf("/", slashIdx + 1)
    }

    if (files.length >= MAX_FILES) break
  }

  const all = [...files, ...dirs]
  all.sort((a, b) => a.localeCompare(b))
  return all
}

async function walkFallback(root: string, signal?: AbortSignal): Promise<string[]> {
  const entriesOut: string[] = []
  const queue: string[] = [""]

  while (queue.length > 0 && entriesOut.length < MAX_FILES) {
    if (signal?.aborted) break
    const relDir = queue.shift()!
    const absDir = relDir ? path.join(root, relDir) : root
    let entries
    try {
      entries = await readdir(absDir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (FALLBACK_SKIP_DIRS.has(entry.name)) continue
        const nextDir = relDir ? `${relDir}/${entry.name}` : entry.name
        queue.push(nextDir)
        entriesOut.push(`${nextDir}/`)
        if (entriesOut.length >= MAX_FILES) break
      } else if (entry.isFile() || entry.isSymbolicLink()) {
        entriesOut.push(relDir ? `${relDir}/${entry.name}` : entry.name)
        if (entriesOut.length >= MAX_FILES) break
      }
    }
  }

  entriesOut.sort((a, b) => a.localeCompare(b))
  return entriesOut
}

async function listRepoFiles(directory: string, signal?: AbortSignal): Promise<string[]> {
  try {
    const res = await runCommand(
      "rg",
      ["--files", "--hidden", "--glob", "!.git"],
      directory,
      signal,
    )
    if (res.stdout.length > 0 || res.code === 0 || res.code === 1) {
      return collectPathsWithDirs(res.stdout)
    }
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return []
  }

  try {
    const res = await runCommand(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard"],
      directory,
      signal,
    )
    if (res.code === 0) {
      return collectPathsWithDirs(res.stdout)
    }
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return []
  }

  return walkFallback(directory, signal)
}

export default Plugin.define({
  id: "file_picker",
  async setup(ctx) {
    const staged = new Map<string, string[]>()
    const consumedByMessage = new Map<string, string[]>()

    const getFiles = (scope: string): string[] => [...(staged.get(scope) ?? [])]

    const emitChanged = async (
      registration: Awaited<ReturnType<typeof ctx.rpc.register<typeof FilePickerRpc>>>,
      scope: string,
      files: string[],
    ) => {
      try {
        await registration.events.emit("changed", { scope, files })
      } catch {
        // Ignore subscriber delivery errors
      }
    }

    const rpcReg = await ctx.rpc.register(FilePickerRpc, {
      listFiles: async (_input, context) => {
        const files = await listRepoFiles(ctx.location.directory, context.signal)
        return { directory: ctx.location.directory, files }
      },

      getStaged: async (input) => {
        const { scope } = input as { scope: string }
        return { files: getFiles(scope) }
      },

      addFile: async (input) => {
        const { scope, path: filePath } = input as { scope: string; path: string }
        const normalized = filePath.replaceAll("\\", "/")
        const current = staged.get(scope) ?? []
        if (current.includes(normalized)) {
          return { files: [...current], added: false }
        }
        const next = [...current, normalized]
        staged.set(scope, next)
        await emitChanged(rpcReg, scope, next)
        return { files: next, added: true }
      },

      removeFile: async (input) => {
        const { scope, path: filePath } = input as { scope: string; path: string }
        const normalized = filePath.replaceAll("\\", "/")
        const current = staged.get(scope) ?? []
        const next = current.filter((item) => item !== normalized)
        if (next.length === 0) {
          staged.delete(scope)
        } else {
          staged.set(scope, next)
        }
        await emitChanged(rpcReg, scope, next)
        return { files: next }
      },

      clearFiles: async (input) => {
        const { scope } = input as { scope: string }
        staged.delete(scope)
        await emitChanged(rpcReg, scope, [])
        return { files: [] }
      },
    })

    const hookReg = await ctx.session.hook("prompt", (event) => {
      let filesToAttach = consumedByMessage.get(event.messageID)

      if (!filesToAttach) {
        const sessionFiles = staged.get(event.sessionID) ?? []
        const homeFiles = staged.get("home") ?? []
        const merged = Array.from(new Set([...homeFiles, ...sessionFiles]))
        if (merged.length === 0) return

        filesToAttach = merged
        consumedByMessage.set(event.messageID, filesToAttach)
        if (consumedByMessage.size > MAX_CONSUMED_HISTORY) {
          const oldest = consumedByMessage.keys().next().value
          if (oldest) consumedByMessage.delete(oldest)
        }

        if (sessionFiles.length > 0) {
          staged.delete(event.sessionID)
          void emitChanged(rpcReg, event.sessionID, [])
        }
        if (homeFiles.length > 0) {
          staged.delete("home")
          void emitChanged(rpcReg, "home", [])
        }
      }

      if (filesToAttach.length === 0) return

      event.prompt.files ??= []
      const existingUris = new Set(event.prompt.files.map((item) => item.uri))
      for (const relPath of filesToAttach) {
        const absPath = path.resolve(ctx.location.directory, relPath)
        const uri = pathToFileURL(absPath).href
        if (existingUris.has(uri)) continue
        existingUris.add(uri)
        event.prompt.files.push({ uri, name: relPath })
      }
    })

    return async () => {
      await hookReg.dispose()
      await rpcReg.dispose()
    }
  },
})
