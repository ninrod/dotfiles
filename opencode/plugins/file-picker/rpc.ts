import { Rpc } from "@opencode/plugin/rpc"

export const FilePickerRpc = Rpc.define({
  id: "file_picker",
  methods: {
    listFiles: {
      input: {
        type: "object",
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          directory: { type: "string" },
          files: { type: "array", items: { type: "string" } },
        },
        required: ["directory", "files"],
        additionalProperties: false,
      },
    },
    getStaged: {
      input: {
        type: "object",
        properties: {
          scope: { type: "string" },
        },
        required: ["scope"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          files: { type: "array", items: { type: "string" } },
        },
        required: ["files"],
        additionalProperties: false,
      },
    },
    addFile: {
      input: {
        type: "object",
        properties: {
          scope: { type: "string" },
          path: { type: "string" },
        },
        required: ["scope", "path"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          files: { type: "array", items: { type: "string" } },
          added: { type: "boolean" },
        },
        required: ["files", "added"],
        additionalProperties: false,
      },
    },
    removeFile: {
      input: {
        type: "object",
        properties: {
          scope: { type: "string" },
          path: { type: "string" },
        },
        required: ["scope", "path"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          files: { type: "array", items: { type: "string" } },
        },
        required: ["files"],
        additionalProperties: false,
      },
    },
    clearFiles: {
      input: {
        type: "object",
        properties: {
          scope: { type: "string" },
        },
        required: ["scope"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          files: { type: "array", items: { type: "string" } },
        },
        required: ["files"],
        additionalProperties: false,
      },
    },
  },
  events: {
    changed: {
      schema: {
        type: "object",
        properties: {
          scope: { type: "string" },
          files: { type: "array", items: { type: "string" } },
        },
        required: ["scope", "files"],
        additionalProperties: false,
      },
    },
  },
})
