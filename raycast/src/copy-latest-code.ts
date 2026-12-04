import { getPreferenceValues, showHUD } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { getClient } from "./lib/preferences";
import { deliverCode, formatRelative } from "./lib/output";

export default async function Command() {
  const { withinMinutes, pasteAfterCopy } = getPreferenceValues<Preferences.CopyLatestCode>();
  const minutes = Math.min(1440, Math.max(1, Number.parseInt(withinMinutes || "10", 10) || 10));

  try {
    const result = await getClient().latestCode({ withinMinutes: minutes });
    if (result.locked || (result.found && !result.message)) {
      await showHUD(result.quota_notice ?? "A code arrived, but today's quota is used up");
      return;
    }
    if (!result.found || !result.message?.code) {
      await showHUD(`No verification code in the last ${minutes} min`);
      return;
    }
    await deliverCode(result.message, pasteAfterCopy);
    console.log(`Code received ${formatRelative(result.message.received_at)}`);
  } catch (error) {
    await showFailureToast(error, { title: "Could not fetch the latest code" });
  }
}
