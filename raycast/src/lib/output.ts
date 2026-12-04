import { Clipboard, closeMainWindow, showHUD } from "@raycast/api";
import { Message } from "./client";

/** Copies (and optionally pastes) a code; the code is not saved in clipboard history. */
export async function deliverCode(message: Message, paste: boolean) {
  const code = message.code ?? "";
  if (paste) {
    await closeMainWindow();
    await Clipboard.paste(code);
    await Clipboard.copy(code, { concealed: true });
    await showHUD(`Pasted ${code} from ${message.sender}`);
  } else {
    await Clipboard.copy(code, { concealed: true });
    await showHUD(`Copied ${code} from ${message.sender}`);
  }
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}
